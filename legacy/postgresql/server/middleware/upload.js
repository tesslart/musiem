const multer = require("multer");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { bad } = require("../utils/validation");
// Memory buffer allows signature validation before anything is written to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    cb(null, ["image/png", "image/jpeg", "image/webp"].includes(file.mimetype));
  },
}).single("image");
async function save(req, res) {
  const file = req.file;
  if (!file) throw bad("Выберите PNG, JPEG или WebP до 5 МБ.");
  const b = file.buffer;
  let extension;
  if (
    b.length > 8 &&
    b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    extension = "png";
  else if (b.length > 3 && b[0] === 255 && b[1] === 216 && b[2] === 255)
    extension = "jpg";
  else if (
    b.length > 12 &&
    b.toString("ascii", 0, 4) === "RIFF" &&
    b.toString("ascii", 8, 12) === "WEBP"
  )
    extension = "webp";
  else throw bad("Содержимое файла не соответствует изображению.");
  const name = `${crypto.randomUUID()}.${extension}`;
  await fs.mkdir(path.join(__dirname, "../../uploads"), { recursive: true });
  await fs.writeFile(path.join(__dirname, "../../uploads", name), b);
  res.status(201).json({ url: `/uploads/${name}` });
}
module.exports = { upload, save };
