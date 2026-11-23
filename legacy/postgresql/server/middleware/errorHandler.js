function notFound(_req, res) {
  res.status(404).json({ message: "Ресурс не найден." });
}

function errorHandler(err, _req, res, _next) {
  console.error("Request error:", err.code || err.status || err.name);
  if (err.code === "LIMIT_FILE_SIZE")
    return res
      .status(400)
      .json({ message: "Максимальный размер изображения: 5 МБ." });
  if (["23502", "23514", "22P02", "22007", "22008", "22001"].includes(err.code))
    return res.status(400).json({
      message: "Проверьте обязательные поля, даты и диапазоны значений.",
    });
  if (err.status === 400 && !err.publicMessage)
    return res.status(400).json({ message: "Некорректный запрос." });
  if (err.code === "23505")
    return res.status(409).json({ message: "Такая запись уже существует." });
  if (err.code === "23503")
    return res.status(400).json({ message: "Операция нарушает связи данных." });
  res
    .status(err.status || 500)
    .json({ message: err.publicMessage || "Внутренняя ошибка сервера." });
}
module.exports = { notFound, errorHandler };
