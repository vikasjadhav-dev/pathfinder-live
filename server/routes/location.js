/**
 * Location REST Routes
 * ---------------------
 * Exposes Path Replay data — query stored GPS events by userId and time range.
 */

import { Router } from "express";
import { LocationEvent } from "../models/LocationEvent.js";

const router = Router();

/**
 * GET /api/locations/:userId/history
 * Query params: from (ISO date), to (ISO date), limit (default 500)
 *
 * Returns ordered array of {lat, lng, createdAt} for path replay.
 */
router.get("/:userId/history", async (req, res) => {
  try {
    const { userId } = req.params;
    const { from, to, limit = 500 } = req.query;

    const filter = { userId };

    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = new Date(from);
      if (to)   filter.createdAt.$lte = new Date(to);
    }

    const events = await LocationEvent.find(filter)
      .sort({ createdAt: 1 })
      .limit(Number(limit))
      .select("coordinates accuracy heading speed createdAt -_id")
      .lean();

    res.json({ userId, count: events.length, events });
  } catch (err) {
    console.error("History query error:", err);
    res.status(500).json({ error: "Failed to retrieve location history" });
  }
});

/**
 * GET /api/locations/:userId/latest
 * Returns the most recent GPS event for a given user.
 */
router.get("/:userId/latest", async (req, res) => {
  try {
    const event = await LocationEvent.findOne({ userId: req.params.userId })
      .sort({ createdAt: -1 })
      .select("coordinates accuracy createdAt -_id")
      .lean();

    if (!event) return res.status(404).json({ error: "No events found" });

    res.json(event);
  } catch (err) {
    res.status(500).json({ error: "Query failed" });
  }
});

/**
 * DELETE /api/locations/:userId/history
 * Wipe all stored events for a user (GDPR / data-deletion endpoint).
 */
router.delete("/:userId/history", async (req, res) => {
  try {
    const result = await LocationEvent.deleteMany({ userId: req.params.userId });
    res.json({ deleted: result.deletedCount });
  } catch (err) {
    res.status(500).json({ error: "Deletion failed" });
  }
});

export default router;
