/**
 * The timeline zoom Dawn (StudioTimeline, docs/multitrack-recorder.md) and
 * the stem player (docs/stem-engine.md "Zoom") share: a zoom button
 * multiplies or divides the pixels per second by ZOOM_STEP, a notch of the
 * ⌘/Ctrl-wheel by WHEEL_ZOOM_STEP, within MIN and MAX (the stem player's
 * least is its "fit the whole song" instead of MIN). A followed playhead
 * turns the page within FOLLOW_EDGE_PX of the view's right edge and lands
 * FOLLOW_LEAD_PX in from its left (utils/followScroll.ts).
 */
export const ZOOM_STEP = 1.5;
export const WHEEL_ZOOM_STEP = 1.15;
export const MIN_PX_PER_SECOND = 4;
export const MAX_PX_PER_SECOND = 400;
export const FOLLOW_EDGE_PX = 40;
export const FOLLOW_LEAD_PX = 80;
/** A waveform drawn from decoded audio reads at most this many samples a column: enough for a peak, cheap zoomed out (utils/columnPeak.ts). */
export const WAVE_SAMPLES_PER_COLUMN = 64;
/** A finger on the zoomed lanes pans the view once it has gone this far sideways; short of it, the touch is a tap (utils/laneSwipeStart.ts). */
export const LANE_SWIPE_SLOP_PX = 10;
