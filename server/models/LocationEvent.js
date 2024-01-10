/**
 * LocationEvent Model
 * --------------------
 * Persists every GPS coordinate received from a user.
 * Used for Path Replay: query by userId + time range to reconstruct a journey.
 */

import mongoose from "mongoose";

const locationEventSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true, // Fast lookup for path replay queries
    },

    coordinates: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },

    // Optional enrichment fields from the Geolocation API
    accuracy: { type: Number, default: null },   // meters
    heading: { type: Number, default: null },    // degrees (0–360)
    speed: { type: Number, default: null },      // m/s

    // Denormalized metadata snapshot for fast reads (avoids JOIN-style lookups)
    metadata: {
      deviceType: { type: String, default: null },
      sessionId: { type: String, default: null },
    },
  },
  {
    timestamps: true, // createdAt is the event timestamp
  }
);

// Compound index for the most common query: "all events for user X in time range Y–Z"
locationEventSchema.index({ userId: 1, createdAt: -1 });

// TTL index: auto-expire raw events after 30 days to manage storage
locationEventSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24 * 30 }
);

export const LocationEvent = mongoose.model("LocationEvent", locationEventSchema);
