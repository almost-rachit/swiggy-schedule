import { Router } from 'express';
import { optionalAuth } from '../middleware/authMiddleware.js';
import { swiggyMcpService } from '../services/swiggyMcpService.js';

const router = Router();

router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const hasFilter =
      req.query.q ||
      req.query.query ||
      req.query.cuisine ||
      req.query.maxPrice ||
      req.query.vegOnly ||
      req.query.mealType;
    const result = await swiggyMcpService.searchRestaurantsAndMenu({
      userId: req.user?.id || null,
      query: req.query.q || req.query.query || '',
      cuisine: req.query.cuisine || '',
      maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
      vegOnly: req.query.vegOnly === 'true',
      mealType: req.query.mealType || undefined,
      campusBatch: req.query.campusBatch === 'true',
    });
    res.json({
      restaurants: result.restaurants,
      food_items: result.food_items,
      mcp_mode: result.mode,
      ...(hasFilter ? { filtered: true } : {}),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
