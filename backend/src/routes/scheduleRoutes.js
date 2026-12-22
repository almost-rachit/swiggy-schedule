import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  createSchedule,
  deleteSchedule,
  generateScheduleOccurrences,
  getHolidays,
  getScheduleOccurrences,
  getSchedules,
  pauseSchedule,
  resumeSchedule,
  skipDateForSchedule,
  toggleAllSchedules,
  toggleSchedule,
  toggleScheduleAutoConfirm,
  unskipDateForSchedule,
  updateSchedule,
} from '../controllers/scheduleController.js';

const router = Router();
router.use(requireAuth);

router.get('/holidays', getHolidays);
router.post('/toggle-all', toggleAllSchedules);
router.get('/', getSchedules);
router.post('/', createSchedule);
router.put('/:id', updateSchedule);
router.patch('/:id/pause', pauseSchedule);
router.patch('/:id/resume', resumeSchedule);
router.patch('/:id/toggle', toggleSchedule);
router.patch('/:id/auto-confirm', toggleScheduleAutoConfirm);
router.delete('/:id', deleteSchedule);
router.get('/:id/occurrences', getScheduleOccurrences);
router.post('/:id/generate', generateScheduleOccurrences);
router.post('/:id/skip-date', skipDateForSchedule);
router.post('/:id/unskip-date', unskipDateForSchedule);

export default router;