// Keep these in sync with the frontend.

const CONSULTATION_TYPES = [
  "Weight Management",
  "Medical Nutrition Therapy",
  "Health Meal Planning",
  "Nutrition Education",
];

const TIMES = [
  "9:00 AM", "9:30 AM", "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM",
  "2:00 PM", "2:30 PM", "3:00 PM", "3:30 PM", "4:00 PM", "4:30 PM",
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/; // YYYY-MM-DD

module.exports = { CONSULTATION_TYPES, TIMES, EMAIL_RE, DATE_RE };
