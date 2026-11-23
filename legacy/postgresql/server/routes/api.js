const router = require("express").Router();
const asyncHandler = require("../utils/asyncHandler");
const auth = require("../controllers/authController"),
  content = require("../controllers/contentController"),
  user = require("../controllers/userController"),
  quiz = require("../controllers/quizController"),
  admin = require("../controllers/adminController");
const {
  optionalAuth,
  requireAuth,
  requireAdmin,
} = require("../middleware/auth");
const profile = require("../controllers/profileController"),
  routes = require("../controllers/routeController");
const images = require("../middleware/upload");
const adminUsers = require("../controllers/adminUserController");
router.post(
  "/admin/users",
  requireAuth,
  requireAdmin,
  asyncHandler(adminUsers.create),
);
router.put(
  "/admin/users/:id",
  requireAuth,
  requireAdmin,
  asyncHandler(adminUsers.update),
);
router.delete(
  "/admin/users/:id",
  requireAuth,
  requireAdmin,
  asyncHandler(adminUsers.remove),
);
router.post(
  "/admin/upload",
  requireAuth,
  requireAdmin,
  images.upload,
  asyncHandler(images.save),
);
router.get(
  "/admin/meta",
  requireAuth,
  requireAdmin,
  asyncHandler(admin.metadata),
);
router.get(
  "/admin/:type/:id",
  requireAuth,
  requireAdmin,
  asyncHandler(admin.one),
);
router.get(
  "/popular",
  asyncHandler(async (_req, res) =>
    res.json(await require("../models/adminModel").popular()),
  ),
);
router.get(
  "/health",
  asyncHandler(async (_req, res) => {
    await require("../config/database").query("SELECT 1");
    res.json({ status: "ok" });
  }),
);
router.get("/options", asyncHandler(content.options));
router.get(
  "/daily",
  asyncHandler(require("../controllers/homeController").daily),
);
router.get("/stats", asyncHandler(content.stats));
router.get("/quizzes", asyncHandler(quiz.list));
router.get("/profile", requireAuth, asyncHandler(profile.profile));
router.post("/views", requireAuth, asyncHandler(profile.view));
router.get("/routes", asyncHandler(routes.list));
router.get("/routes/:slug", asyncHandler(routes.one));
router.post("/routes/:id/save", requireAuth, asyncHandler(routes.save));
router.delete("/routes/:id/save", requireAuth, asyncHandler(routes.remove));
router.post("/auth/register", asyncHandler(auth.register));
router.post("/auth/login", asyncHandler(auth.login));
router.get("/auth/me", requireAuth, asyncHandler(auth.me));
router.get("/content/:type", asyncHandler(content.list));
router.get("/content/:type/:slug", asyncHandler(content.one));
router.get("/search", asyncHandler(content.search));
router.get("/timeline", asyncHandler(content.timeline));
router.get("/quiz", asyncHandler(quiz.getQuiz));
router.post("/quiz/submit", optionalAuth, asyncHandler(quiz.submit));
router.get("/favorites", requireAuth, asyncHandler(user.favorites));
router.post("/favorites", requireAuth, asyncHandler(user.addFavorite));
router.delete(
  "/favorites/:type/:id",
  requireAuth,
  asyncHandler(user.removeFavorite),
);
router.get(
  "/admin/stats",
  requireAuth,
  requireAdmin,
  asyncHandler(admin.stats),
);
router.get(
  "/admin/users",
  requireAuth,
  requireAdmin,
  asyncHandler(admin.users),
);
router.put(
  "/admin/users/:id/role",
  requireAuth,
  requireAdmin,
  asyncHandler(admin.role),
);
router.get("/admin/:type", requireAuth, requireAdmin, asyncHandler(admin.list));
router.post(
  "/admin/:type",
  requireAuth,
  requireAdmin,
  asyncHandler(admin.create),
);
router.put(
  "/admin/:type/:id",
  requireAuth,
  requireAdmin,
  asyncHandler(admin.update),
);
router.delete(
  "/admin/:type/:id",
  requireAuth,
  requireAdmin,
  asyncHandler(admin.remove),
);
module.exports = router;
