import { HOLIDAYS } from '../config/holidays.js';
import { scheduleStore } from '../db/scheduleStore.js';
import {
  createUserSchedule,
  deleteUserSchedule,
  generateOccurrencesForSchedule,
  listScheduleOccurrences,
  listUserSchedules,
  setAllSchedulesActiveState,
  setScheduleActiveState,
  skipScheduleDate,
  unskipScheduleDate,
  updateUserSchedule,
  ValidationError,
} from '../services/scheduleService.js';

export async function getHolidays(_req, res) {
  res.json({ holidays: HOLIDAYS });
}

export async function getSchedules(req, res, next) {
  try {
    const schedules = await listUserSchedules(req.user.id, { dbClient: req.dbClient });
    res.json({ schedules });
  } catch (err) {
    next(err);
  }
}

export async function createSchedule(req, res, next) {
  try {
    const result = await createUserSchedule(req.user.id, req.body, {
      dbClient: req.dbClient,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateSchedule(req, res, next) {
  try {
    const schedule = await updateUserSchedule(
      req.user.id,
      req.params.id,
      req.body,
      { dbClient: req.dbClient }
    );
    res.json({ schedule });
  } catch (err) {
    next(err);
  }
}

export async function pauseSchedule(req, res, next) {
  try {
    const result = await setScheduleActiveState(req.user.id, req.params.id, false, {
      dbClient: req.dbClient,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function resumeSchedule(req, res, next) {
  try {
    const result = await setScheduleActiveState(req.user.id, req.params.id, true, {
      dbClient: req.dbClient,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function toggleSchedule(req, res, next) {
  try {
    const result = await setScheduleActiveState(req.user.id, req.params.id, undefined, {
      dbClient: req.dbClient,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function toggleScheduleAutoConfirm(req, res, next) {
  try {
    const raw = req.body?.auto_confirm;
    if (typeof raw !== 'boolean') {
      throw new ValidationError('auto_confirm must be a boolean');
    }
    const result = await updateUserSchedule(
      req.user.id,
      req.params.id,
      { auto_confirm: raw },
      { dbClient: req.dbClient }
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function toggleAllSchedules(req, res, next) {
  try {
    const active = req.body?.active;
    if (typeof active !== 'boolean') {
      throw new ValidationError('active must be a boolean');
    }
    const result = await setAllSchedulesActiveState(req.user.id, active, {
      dbClient: req.dbClient,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteSchedule(req, res, next) {
  try {
    const result = await deleteUserSchedule(req.user.id, req.params.id, {
      dbClient: req.dbClient,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getScheduleOccurrences(req, res, next) {
  try {
    const occurrences = await listScheduleOccurrences(req.user.id, req.params.id, {
      dbClient: req.dbClient,
    });
    res.json({ occurrences });
  } catch (err) {
    next(err);
  }
}

export async function skipDateForSchedule(req, res, next) {
  try {
    const result = await skipScheduleDate(
      req.user.id,
      req.params.id,
      req.body?.date,
      { dbClient: req.dbClient }
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function unskipDateForSchedule(req, res, next) {
  try {
    const result = await unskipScheduleDate(
      req.user.id,
      req.params.id,
      req.body?.date,
      { dbClient: req.dbClient }
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function generateScheduleOccurrences(req, res, next) {
  try {
    const schedule = await scheduleStore.getScheduleById(req.params.id, req.user.id, {
      dbClient: req.dbClient,
    });
    if (!schedule) {
      throw new ValidationError('Schedule not found', 404);
    }

    const { daysAhead = 7, startDate = null } = req.body || {};
    const generated = await generateOccurrencesForSchedule(schedule, {
      daysAhead,
      startDateStr: startDate,
      dbClient: req.dbClient,
    });

    res.status(201).json({
      schedule_id: schedule.id,
      active: schedule.active,
      generated_occurrences: generated,
    });
  } catch (err) {
    next(err);
  }
}
