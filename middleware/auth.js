const jwt = require("jsonwebtoken");

// Checks for "Authorization: Bearer <token>" and that the token has one of the allowed roles.
// Admin tokens can't open patient-only routes, and patient tokens can't open admin routes.
function requireRole(...roles) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;

    if (!token) return res.status(401).json({ message: "Please log in." });

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      if (!roles.includes(payload.role)) throw new Error("Wrong role");
      req.user = payload;
      next();
    } catch {
      res.status(401).json({ message: "Your session has expired. Please log in again." });
    }
  };
}

module.exports = {
  requireAdmin: requireRole("admin"),
  requirePatient: requireRole("patient"),
  // Either a patient or an admin
  requireSignedIn: requireRole("patient", "admin"),
};
