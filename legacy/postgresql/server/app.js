require("dotenv").config();
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const api = require("./routes/api");
const { notFound, errorHandler } = require("./middleware/errorHandler");
if (!process.env.JWT_SECRET)
  throw new Error("JWT_SECRET is required. Copy .env.example to .env.");
if (
  process.env.NODE_ENV === "production" &&
  (process.env.JWT_SECRET.length < 32 ||
    /replace_with|change_me|your_secret|example_secret/i.test(
      process.env.JWT_SECRET,
    ))
)
  throw new Error(
    "Production requires a random JWT_SECRET of at least 32 characters.",
  );
const app = express();
if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://unpkg.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests:
          process.env.NODE_ENV === "production" ? [] : null,
      },
    },
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));
app.use(
  "/api/auth",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 80,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);
app.use("/api", api);
app.use(express.static(path.join(__dirname, "../client")));
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.status(404).sendFile(path.join(__dirname, "../client/404.html"));
});
app.use(notFound);
app.use(errorHandler);
if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const server = app.listen(port, () =>
    console.log(`Qazaq History: http://localhost:${port}`),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () =>
      server.close(() =>
        require("./config/database")
          .end()
          .then(() => process.exit(0)),
      ),
    );
}
module.exports = app;
