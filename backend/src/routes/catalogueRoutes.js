import { Router } from 'express';
import { optionalAuth } from '../middleware/authMiddleware.js';
import { swiggyMcpService } from '../services/swiggyMcpService.js';

const router = Router();

// short-TTL in-memory cache for unfiltered read-only public catalogue responses
const CATALOGUE_CACHE_TTL_MS = 300_000;
let catalogueCache = { expiresAt: 0, payload: null };

router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const hasFilter =
      req.query.q ||
      req.query.query ||
      req.query.cuisine ||
      req.query.maxPrice ||
      req.query.vegOnly ||
      req.query.mealType ||
      req.query.campusBatch === 'true';

    if (!hasFilter && catalogueCache.payload && Date.now() < catalogueCache.expiresAt) {
      return res.json(catalogueCache.payload);
    }

    const result = await swiggyMcpService.searchRestaurantsAndMenu({
      userId: req.user?.id || null,
      query: req.query.q || req.query.query || '',
      cuisine: req.query.cuisine || '',
      maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
      vegOnly: req.query.vegOnly === 'true',
      mealType: req.query.mealType || undefined,
      campusBatch: req.query.campusBatch === 'true',
    });
    const payload = {
      restaurants: result.restaurants,
      food_items: result.food_items,
      mcp_mode: result.mode,
      ...(hasFilter ? { filtered: true } : {}),
    };
    if (!hasFilter) {
      catalogueCache = {
        expiresAt: Date.now() + CATALOGUE_CACHE_TTL_MS,
        payload,
      };
    }
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

export default router;
