const jwt = require("jsonwebtoken");

// Checks for "Authorization: Bearer <token>" and that the token has the expected role.
// Admin tokens can't open patient routes, and patient tokens can't open admin routes.
function requireRole(role) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;

    if (!token) return res.status(401).json({ message: "Please log in." });

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      if (payload.role !== role) throw new Error("Wrong role");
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
};
