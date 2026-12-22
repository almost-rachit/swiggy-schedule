import crypto from 'crypto';
import { env } from '../config/env.js';
import { scheduleStore } from '../db/scheduleStore.js';
import { calculatePricing } from './aiRecommendationService.js';

const MAX_TRACES_PER_SESSION = 80;
const MCP_PROTOCOL_VERSION = '2025-03-26';
const DEFAULT_MCP_TIMEOUT_MS = 8000;
export const SANDBOX_DISCLAIMER =
  'Simulated Swiggy MCP sandbox response. No live order or external restaurant dispatch was placed.';
const VALID_MCP_TOOL_NAMES = new Set([
  'swiggy_get_saved_addresses',
  'swiggy_search_menu',
  'swiggy_verify_item',
  'swiggy_create_cart',
  'swiggy_report_demand_adjustment',
  'swiggy_track_order',
]);

function makeMcpError(code, message, status = 400) {
  return Object.assign(new Error(message), { code, status });
}

function logMcpCall({ toolName, mode, durationMs, status, requestId = null, errorCode = null }) {
  const entry = {
    event: 'mcp_tool_call',
    toolName,
    mode: String(mode || 'SANDBOX').toUpperCase(),
    durationMs: Math.max(0, Math.round(Number(durationMs) || 0)),
    status,
    requestId: requestId || null,
    errorCode: errorCode || null,
    ts: new Date().toISOString(),
  };
  console.info(JSON.stringify(entry));
}

export function validateMcpToolArgs(toolName, args = {}) {
  if (!VALID_MCP_TOOL_NAMES.has(toolName)) {
    throw makeMcpError('MCP_TOOL_NOT_FOUND', `Unknown Swiggy MCP tool: ${toolName}`, 404);
  }
  if (!args || typeof args !== 'object' || Array.isArray(args)) {
    throw makeMcpError('MCP_VALIDATION_ERROR', 'Tool arguments must be a JSON object', 400);
  }

  if (toolName === 'swiggy_get_saved_addresses') {
    if (!args.userId || typeof args.userId !== 'string' || !args.userId.trim()) {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'userId (non-empty string) is required', 400);
    }
    return;
  }

  if (toolName === 'swiggy_search_menu') {
    if (args.query !== undefined && typeof args.query !== 'string') {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'query must be a string', 400);
    }
    if (args.cuisine !== undefined && typeof args.cuisine !== 'string') {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'cuisine must be a string', 400);
    }
    if (args.maxPrice !== undefined && (!Number.isFinite(Number(args.maxPrice)) || Number(args.maxPrice) < 0)) {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'maxPrice must be a non-negative number', 400);
    }
    if (args.vegOnly !== undefined && typeof args.vegOnly !== 'boolean') {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'vegOnly must be a boolean', 400);
    }
    return;
  }

  if (toolName === 'swiggy_verify_item') {
    if (!args.itemId || typeof args.itemId !== 'string' || !args.itemId.trim()) {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'itemId (non-empty string) is required', 400);
    }
    return;
  }

  if (toolName === 'swiggy_create_cart') {
    if (!args.userId || typeof args.userId !== 'string' || !args.userId.trim()) {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'userId (non-empty string) is required', 400);
    }
    const resolvedItemId = args.itemId || args.item?.id;
    if (!resolvedItemId || typeof resolvedItemId !== 'string' || !resolvedItemId.trim()) {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'itemId (non-empty string) is required', 400);
    }
    return;
  }

  if (toolName === 'swiggy_report_demand_adjustment') {
    if (
      args.skippedCount === undefined ||
      !Number.isFinite(Number(args.skippedCount)) ||
      Number(args.skippedCount) < 0
    ) {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'skippedCount (non-negative number) is required', 400);
    }
    if (!args.dateRange || typeof args.dateRange !== 'string' || !args.dateRange.trim()) {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'dateRange (non-empty string) is required', 400);
    }
    return;
  }

  if (toolName === 'swiggy_track_order') {
    if (!args.orderId || typeof args.orderId !== 'string' || !args.orderId.trim()) {
      throw makeMcpError('MCP_VALIDATION_ERROR', 'orderId (non-empty string) is required', 400);
    }
  }
}

export const SWIGGY_MCP_TOOLS = [
  {
    name: 'swiggy_get_saved_addresses',
    title: 'Fetch Campus & Hostel Addresses',
    description:
      'Retrieve verified campus, hostel block, and academic gate drop-off locations for delivery scheduling.',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
      },
      required: ['userId'],
    },
  },
  {
    name: 'swiggy_search_menu',
    title: 'Search Campus Partner Restaurants & Menus',
    description:
      'Search student-friendly restaurants and dishes filtered by meal slot, dietary tag, cuisine, and price cap.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        cuisine: { type: 'string' },
        maxPrice: { type: 'number' },
        vegOnly: { type: 'boolean' },
        dietaryType: { type: 'string' },
        mealType: { type: 'string' },
      },
    },
  },
  {
    name: 'swiggy_verify_item',
    title: 'Verify Live Item Availability & Price',
    description:
      'Check live restaurant hours, dish stock status, and server-authoritative pricing before confirmation.',
    inputSchema: {
      type: 'object',
      properties: {
        itemId: { type: 'string' },
        restaurantId: { type: 'string' },
        campusBatch: { type: 'boolean' },
      },
      required: ['itemId'],
    },
  },
  {
    name: 'swiggy_create_cart',
    title: 'Create Verified Swiggy Cart Handoff',
    description:
      'Build a consent-confirmed Swiggy cart payload with hostel drop-off and Campus Batch Student Rewards applied.',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        itemId: { type: 'string' },
        addressLabel: { type: 'string' },
        batchSlot: { type: 'string' },
        studentRewardsApplied: { type: 'boolean' },
        paymentMethod: { type: 'string' },
      },
      required: ['userId', 'itemId'],
    },
  },
  {
    name: 'swiggy_report_demand_adjustment',
    title: 'Report Early Skip Demand Signal',
    description:
      'Notify partner kitchens early when students pause or skip meals so prep volume adjusts and food waste drops.',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        skippedCount: { type: 'number' },
        dateRange: { type: 'string' },
        reason: { type: 'string' },
      },
      required: ['skippedCount', 'dateRange'],
    },
  },
  {
    name: 'swiggy_track_order',
    title: 'Track Live Campus Order Status',
    description:
      'Retrieve live kitchen prep, rider dispatch, and hostel gate ETA updates for a confirmed meal order.',
    inputSchema: {
      type: 'object',
      properties: {
        userId: { type: 'string' },
        orderId: { type: 'string' },
        addressLabel: { type: 'string' },
      },
      required: ['orderId'],
    },
  },
];

const DEFAULT_CAMPUS_ADDRESSES = [
  {
    id: 'addr-hostel-b',
    label: 'Hostel Block B · Campus Gate',
    tag: 'Hostel',
    area: 'Main University Campus',
    city: 'Bengaluru',
    is_default: true,
    campus_zone: true,
  },
  {
    id: 'addr-library-quad',
    label: 'Central Library Study Quad',
    tag: 'Library',
    area: 'Academic Block East',
    city: 'Bengaluru',
    is_default: false,
    campus_zone: true,
  },
  {
    id: 'addr-sac-canteen',
    label: 'Student Activity Center Drop',
    tag: 'Campus Hub',
    area: 'South Sports Gate',
    city: 'Bengaluru',
    is_default: false,
    campus_zone: true,
  },
];

let mcpFetchOverride = null;
const sessionTraces = [];

export function setMcpFetchOverride(fn) {
  mcpFetchOverride = typeof fn === 'function' ? fn : null;
}

export function clearMcpTraces() {
  sessionTraces.length = 0;
}

function appendTrace({
  userId = null,
  toolName,
  transport,
  status,
  latencyMs,
  summary,
  metadata = {},
}) {
  const entry = {
    id: `mcp-${crypto.randomUUID().slice(0, 8)}`,
    user_id: userId || null,
    tool_name: toolName,
    transport,
    status,
    latency_ms: Math.max(1, Math.round(Number(latencyMs) || 1)),
    summary: String(summary || ''),
    metadata,
    created_at: new Date().toISOString(),
  };
  sessionTraces.unshift(entry);
  if (sessionTraces.length > MAX_TRACES_PER_SESSION) {
    sessionTraces.length = MAX_TRACES_PER_SESSION;
  }
  return entry;
}

async function handleSandboxJsonRpc(rpcRequest) {
  const { id, method, params = {} } = rpcRequest || {};

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: SWIGGY_MCP_TOOLS,
      },
    };
  }

  if (method !== 'tools/call') {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unsupported MCP method: ${method}` },
    };
  }

  const toolName = params?.name;
  const args = params?.arguments || {};

  if (toolName === 'swiggy_get_saved_addresses') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        structuredContent: {
          addresses: DEFAULT_CAMPUS_ADDRESSES,
          default_address: DEFAULT_CAMPUS_ADDRESSES[0],
        },
        content: [
          {
            type: 'text',
            text: `Loaded ${DEFAULT_CAMPUS_ADDRESSES.length} verified campus drop-off points.`,
          },
        ],
      },
    };
  }

  if (toolName === 'swiggy_search_menu') {
    const catalogue = await scheduleStore.listCatalogue();
    const q = String(args.query || '')
      .trim()
      .toLowerCase();
    const cuisine = String(args.cuisine || '')
      .trim()
      .toLowerCase();
    const maxPrice = Number(args.maxPrice || 0);
    const mealType = args.mealType ? String(args.mealType).toLowerCase() : null;
    const dietaryType = args.vegOnly ? 'veg' : args.dietaryType ? String(args.dietaryType).toLowerCase() : null;

    const filteredItems = (catalogue.food_items || []).filter((item) => {
      if (q) {
        const hay = `${item.name} ${item.restaurant_name} ${item.cuisine} ${item.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (cuisine && !String(item.cuisine || '').toLowerCase().includes(cuisine)) {
        return false;
      }
      if (mealType && Array.isArray(item.meal_tags) && !item.meal_tags.includes(mealType)) {
        return false;
      }
      if (dietaryType === 'veg' && item.dietary_type !== 'veg') {
        return false;
      }
      if (dietaryType === 'vegan' && !item.is_vegan) {
        return false;
      }
      if (maxPrice > 0) {
        const pricing = calculatePricing(item, { campusBatch: Boolean(args.campusBatch) });
        if (pricing.total_payable > maxPrice) return false;
      }
      return true;
    });

    return {
      jsonrpc: '2.0',
      id,
      result: {
        structuredContent: {
          restaurants: catalogue.restaurants || [],
          food_items: filteredItems,
        },
        content: [
          {
            type: 'text',
            text: `Matched ${filteredItems.length} campus dishes across ${(catalogue.restaurants || []).length} kitchens.`,
          },
        ],
      },
    };
  }

  if (toolName === 'swiggy_verify_item') {
    const catalogue = await scheduleStore.listCatalogue();
    const item = (catalogue.food_items || []).find((f) => f.id === args.itemId) || null;
    if (!item) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          structuredContent: {
            found: false,
            available: false,
            item: null,
            pricing: null,
          },
          content: [{ type: 'text', text: 'Dish not found in Swiggy Food catalogue.' }],
        },
      };
    }

    const available = Boolean(item.availability_status && item.restaurant_available);
    const pricing = calculatePricing(item, { campusBatch: Boolean(args.campusBatch) });

    return {
      jsonrpc: '2.0',
      id,
      result: {
        structuredContent: {
          found: true,
          available,
          item,
          pricing,
        },
        content: [
          {
            type: 'text',
            text: available
              ? `${item.name} verified in stock at ₹${pricing.total_payable}.`
              : `${item.name} is currently unavailable.`,
          },
        ],
      },
    };
  }

  if (toolName === 'swiggy_create_cart') {
    const itemId = args.itemId;
    const item = args.item || (itemId ? await scheduleStore.getFoodItemById(itemId) : null);
    if (!item) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: 'Cannot create Swiggy cart: food item not found' },
      };
    }

    const studentRewardsApplied = Boolean(args.studentRewardsApplied);
    const pricing =
      args.pricing || calculatePricing(item, { campusBatch: studentRewardsApplied });
    const deliverySavings = studentRewardsApplied
      ? Number(pricing.student_rewards_savings ?? pricing.original_delivery_fee ?? 0)
      : 0;
    const cartId = `swg-cart-${crypto.randomUUID().slice(0, 8)}`;
    const addressLabel = args.addressLabel || DEFAULT_CAMPUS_ADDRESSES[0].label;

    const cart = {
      cart_id: cartId,
      restaurant_id: item.restaurant_id,
      restaurant_name: item.restaurant_name,
      item_id: item.id,
      item_name: item.name,
      quantity: 1,
      address_label: addressLabel,
      batch_slot: args.batchSlot || null,
      student_rewards_applied: studentRewardsApplied,
      delivery_fee: pricing.delivery_fee,
      delivery_savings: deliverySavings,
      platform_fee: pricing.platform_fee,
      total_payable: pricing.total_payable,
      payment_method: args.paymentMethod || 'upi',
      status: 'CART_READY_SIMULATED',
      created_at: new Date().toISOString(),
    };

    return {
      jsonrpc: '2.0',
      id,
      result: {
        structuredContent: {
          cart,
          simulated: true,
        },
        content: [
          {
            type: 'text',
            text: `[SANDBOX] Cart ${cartId} staged for ${item.name} (${addressLabel})${
              studentRewardsApplied ? ` · Saved ₹${deliverySavings} via Student Rewards` : ''
            }. Simulated only, no live order placed.`,
          },
        ],
      },
    };
  }

  if (toolName === 'swiggy_report_demand_adjustment') {
    const skippedCount = Math.max(0, Number(args.skippedCount || 0));
    const dateRange = String(args.dateRange || 'upcoming');
    const reason = String(args.reason || 'manual');
    const signalId = `sig-${crypto.randomUUID().slice(0, 8)}`;
    return {
      jsonrpc: '2.0',
      id,
      result: {
        structuredContent: {
          signal: {
            signal_id: signalId,
            skipped_count: skippedCount,
            date_range: dateRange,
            reason,
            estimated_food_saved_grams: skippedCount * 350,
            reported_at: new Date().toISOString(),
          },
        },
        content: [
          {
            type: 'text',
            text: `Reported ${skippedCount} early skip${skippedCount === 1 ? '' : 's'} (${dateRange}) to reduce kitchen prep waste.`,
          },
        ],
      },
    };
  }

  if (toolName === 'swiggy_track_order') {
    const orderId = String(args.orderId || 'ord-campus');
    const addressLabel = String(args.addressLabel || 'Hostel Block B · Campus Gate');
    return {
      jsonrpc: '2.0',
      id,
      result: {
        structuredContent: {
          simulated: true,
          tracking: {
            order_id: orderId,
            stage: 'out_for_gate',
            eta_minutes: 14,
            delay_minutes: 0,
            drop_point: addressLabel,
            simulated: true,
            updated_at: new Date().toISOString(),
          },
        },
        content: [
          {
            type: 'text',
            text: `[SANDBOX] Simulated tracking for ${orderId} (14 min sample ETA) to ${addressLabel}.`,
          },
        ],
      },
    };
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Unknown Swiggy MCP tool: ${toolName}` },
  };
}

async function callLiveHttpJsonRpc(rpcRequest, { fetchOverride, timeoutMs } = {}) {
  const fetcher = fetchOverride || globalThis.fetch;
  if (typeof fetcher !== 'function') {
    throw makeMcpError('MCP_UNAVAILABLE', 'HTTP fetch unavailable for Live MCP transport', 503);
  }
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (env.mcp.token) {
    headers.Authorization = `Bearer ${env.mcp.token}`;
  }

  const effectiveTimeout = Number(timeoutMs || env.mcp.timeoutMs || DEFAULT_MCP_TIMEOUT_MS);
  const controller = new AbortController();
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      controller.abort();
      reject(
        makeMcpError('MCP_TIMEOUT', `Live MCP request timed out after ${effectiveTimeout}ms`, 504)
      );
    }, effectiveTimeout);
    if (typeof timerId.unref === 'function') timerId.unref();
  });

  try {
    const response = await Promise.race([
      fetcher(env.mcp.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(rpcRequest),
        signal: controller.signal,
      }),
      timeoutPromise,
    ]);
    if (!response.ok) {
      throw makeMcpError('MCP_UNAVAILABLE', `Live MCP HTTP ${response.status}`, 502);
    }
    const data = await response.json();
    if (data?.error) {
      throw makeMcpError(
        'MCP_UNAVAILABLE',
        data.error.message || 'Live MCP JSON-RPC error',
        502
      );
    }
    return data;
  } catch (err) {
    if (err?.code === 'MCP_TIMEOUT' || err?.code === 'MCP_UNAVAILABLE') {
      throw err;
    }
    if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
      throw makeMcpError('MCP_TIMEOUT', `Live MCP request timed out after ${effectiveTimeout}ms`, 504);
    }
    throw makeMcpError('MCP_UNAVAILABLE', err?.message || 'Live MCP transport failure', 503);
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

export const swiggyMcpService = {
  getStatus() {
    const mode = env.mcp.enabled ? 'live' : 'sandbox';
    const isSandbox = mode !== 'live';
    return {
      connected: true,
      mode,
      mode_label: isSandbox ? 'SANDBOX' : 'LIVE',
      simulated: isSandbox,
      disclaimer: isSandbox ? SANDBOX_DISCLAIMER : null,
      transport: env.mcp.enabled ? 'streamable-http' : 'jsonrpc-sandbox',
      protocol_version: MCP_PROTOCOL_VERSION,
      server_name: 'swiggy-food-mcp',
      url_configured: Boolean(env.mcp.url),
      token_configured: Boolean(env.mcp.token),
      timeout_ms: Number(env.mcp.timeoutMs || DEFAULT_MCP_TIMEOUT_MS),
      tools_count: SWIGGY_MCP_TOOLS.length,
      tools: SWIGGY_MCP_TOOLS.map((t) => ({
        name: t.name,
        title: t.title,
        description: t.description,
      })),
    };
  },

  async listTools({ fetchOverride } = {}) {
    const rpcRequest = {
      jsonrpc: '2.0',
      id: crypto.randomUUID(),
      method: 'tools/list',
      params: {},
    };
    if (env.mcp.enabled && env.mcp.url) {
      try {
        const res = await callLiveHttpJsonRpc(rpcRequest, { fetchOverride });
        return {
          mode: 'live',
          transport: 'streamable-http',
          tools: res?.result?.tools || SWIGGY_MCP_TOOLS,
        };
      } catch {
        // Fallback to deterministic sandbox
      }
    }
    const sandbox = await handleSandboxJsonRpc(rpcRequest);
    return {
      mode: 'sandbox',
      transport: 'jsonrpc-sandbox',
      tools: sandbox.result.tools,
    };
  },

  async callTool(
    toolName,
    args = {},
    { userId = null, requestId = null, fetchOverride, summaryOverride, timeoutMs } = {}
  ) {
    const startedAt = Date.now();
    try {
      validateMcpToolArgs(toolName, args);
    } catch (validationErr) {
      const durationMs = Date.now() - startedAt;
      logMcpCall({
        toolName,
        mode: env.mcp.enabled ? 'LIVE' : 'SANDBOX',
        durationMs,
        status: 'error',
        requestId,
        errorCode: validationErr.code,
      });
      throw validationErr;
    }

    const rpcRequest = {
      jsonrpc: '2.0',
      id: crypto.randomUUID(),
      method: 'tools/call',
      params: {
        name: toolName,
        arguments: args,
      },
    };

    let transport = 'jsonrpc-sandbox';
    let mode = 'sandbox';
    let rpcResponse = null;
    let fallbackErrorCode = null;

    const activeFetch = fetchOverride || mcpFetchOverride;
    if ((env.mcp.enabled && env.mcp.url) || typeof fetchOverride === 'function') {
      try {
        rpcResponse = await callLiveHttpJsonRpc(rpcRequest, {
          fetchOverride: activeFetch,
          timeoutMs,
        });
        transport = 'streamable-http';
        mode = 'live';
      } catch (liveErr) {
        fallbackErrorCode = liveErr?.code || 'MCP_UNAVAILABLE';
        rpcResponse = await handleSandboxJsonRpc(rpcRequest);
        transport = 'sandbox_fallback';
        mode = 'sandbox';
      }
    } else {
      rpcResponse = await handleSandboxJsonRpc(rpcRequest);
    }

    const latencyMs = Date.now() - startedAt;
    const isSandbox = mode !== 'live';
    if (rpcResponse?.error) {
      const errCode =
        rpcResponse.error.code === -32601 ? 'MCP_TOOL_NOT_FOUND' : 'MCP_VALIDATION_ERROR';
      const trace = appendTrace({
        userId,
        toolName,
        transport,
        status: 'error',
        latencyMs,
        summary: rpcResponse.error.message || 'Tool execution failed',
        metadata: { mode, simulated: isSandbox, error_code: errCode },
      });
      logMcpCall({
        toolName,
        mode: isSandbox ? 'SANDBOX' : 'LIVE',
        durationMs: latencyMs,
        status: 'error',
        requestId,
        errorCode: errCode,
      });
      throw Object.assign(new Error(rpcResponse.error.message || 'Swiggy MCP tool failed'), {
        trace,
        code: errCode,
        status: errCode === 'MCP_TOOL_NOT_FOUND' ? 404 : 400,
      });
    }

    const result = rpcResponse?.result || {};
    const contentText =
      summaryOverride ||
      (Array.isArray(result.content) && result.content[0]?.text) ||
      `${toolName} completed`;

    const trace = appendTrace({
      userId,
      toolName,
      transport,
      status: 'ok',
      latencyMs,
      summary: contentText,
      metadata: {
        mode,
        simulated: isSandbox,
        fallback_reason: fallbackErrorCode,
      },
    });
    logMcpCall({
      toolName,
      mode: isSandbox ? 'SANDBOX' : 'LIVE',
      durationMs: latencyMs,
      status: 'ok',
      requestId,
      errorCode: fallbackErrorCode,
    });

    return {
      ok: true,
      mode,
      mode_label: isSandbox ? 'SANDBOX' : 'LIVE',
      simulated: isSandbox,
      disclaimer: isSandbox ? SANDBOX_DISCLAIMER : null,
      transport,
      latency_ms: trace.latency_ms,
      data: result.structuredContent || result,
      trace,
    };
  },

  async getSavedAddresses(userId, opts = {}) {
    const res = await this.callTool(
      'swiggy_get_saved_addresses',
      { userId },
      { userId, ...opts }
    );
    return {
      ...res,
      addresses: res.data?.addresses || DEFAULT_CAMPUS_ADDRESSES,
      default_address: res.data?.default_address || DEFAULT_CAMPUS_ADDRESSES[0],
    };
  },

  async searchRestaurantsAndMenu(filters = {}, opts = {}) {
    const { userId = null, ...searchArgs } = filters;
    const res = await this.callTool('swiggy_search_menu', searchArgs, { userId, ...opts });
    return {
      ...res,
      restaurants: res.data?.restaurants || [],
      food_items: res.data?.food_items || [],
    };
  },

  async verifyItemAvailabilityAndPrice(
    { itemId, restaurantId = null, campusBatch = false, userId = null },
    opts = {}
  ) {
    const res = await this.callTool(
      'swiggy_verify_item',
      { itemId, restaurantId, campusBatch },
      { userId, ...opts }
    );
    return {
      ...res,
      found: Boolean(res.data?.found),
      available: Boolean(res.data?.available),
      item: res.data?.item || null,
      pricing: res.data?.pricing || null,
    };
  },

  async createSwiggyCart(
    {
      userId,
      item,
      itemId,
      pricing,
      addressLabel,
      batchSlot,
      studentRewardsApplied = false,
      paymentMethod = 'upi',
    },
    opts = {}
  ) {
    const res = await this.callTool(
      'swiggy_create_cart',
      {
        userId,
        item,
        itemId: itemId || item?.id,
        pricing,
        addressLabel,
        batchSlot,
        studentRewardsApplied,
        paymentMethod,
      },
      { userId, ...opts }
    );
    return {
      ...res,
      cart: res.data?.cart || null,
    };
  },

  async reportDemandAdjustment(
    { userId = null, skippedCount = 0, dateRange = 'upcoming', reason = 'manual' },
    opts = {}
  ) {
    const res = await this.callTool(
      'swiggy_report_demand_adjustment',
      { userId, skippedCount, dateRange, reason },
      {
        userId,
        summaryOverride: `Early skip signal: ${skippedCount} meal${
          skippedCount === 1 ? '' : 's'
        } (${dateRange}, ${reason})`,
        ...opts,
      }
    );
    return {
      ...res,
      signal: res.data?.signal || null,
    };
  },

  async trackOrderStatus(
    { userId = null, orderId, addressLabel = 'Hostel Block B · Campus Gate' },
    opts = {}
  ) {
    const res = await this.callTool(
      'swiggy_track_order',
      { userId, orderId, addressLabel },
      {
        userId,
        summaryOverride: `Order tracking via Swiggy MCP (${orderId})`,
        ...opts,
      }
    );
    return {
      ...res,
      tracking: res.data?.tracking || null,
    };
  },

  getTracesForUser(userId, { limit = 10 } = {}) {
    const max = Math.min(25, Math.max(1, Number(limit) || 10));
    const userTraces = sessionTraces
      .filter((t) => t.user_id && t.user_id === userId)
      .slice(0, max);
    return {
      traces: userTraces,
      count: userTraces.length,
      total_user_calls: sessionTraces.filter((t) => t.user_id === userId).length,
      status: this.getStatus(),
    };
  },
};
