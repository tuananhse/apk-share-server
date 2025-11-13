const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const os = require("os");
const mime = require("mime-types");
const sanitizeFilename = require("sanitize-filename");

const UPLOAD_DIR = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
const PORT = process.env.PORT || 3000;

app.use("/uploads", express.static(UPLOAD_DIR));
app.use(express.static(path.join(__dirname, "public")));

// Storage: lưu trữ với tiền tố timestamp để tránh trùng tên
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    // sanitize để loại ký tự nguy hiểm, và thêm timestamp
    const clean = sanitizeFilename(path.basename(file.originalname)) || "file";
    const filename = `${Date.now()}-${clean}`;
    cb(null, filename);
  },
});

// multer config: cho phép mọi loại file, giới hạn kích thước 200MB mỗi file
const upload = multer({
  storage,
  limits: { fileSize: 200 * 1024 * 1024 }, // 200MB
  // bỏ fileFilter để chấp nhận mọi loại file
});

// POST /upload -> upload 1 file (field name = "file")
app.post("/upload", (req, res) => {
  const singleUpload = upload.single("file");
  singleUpload(req, res, (err) => {
    if (err) return res.status(400).json({ ok: false, message: err.message });
    if (!req.file)
      return res
        .status(400)
        .json({
          ok: false,
          message: "No file uploaded (field name should be 'file')",
        });

    res.json({
      ok: true,
      filename: req.file.filename,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      url: `/uploads/${encodeURIComponent(req.file.filename)}`,
    });
  });
});

// POST /upload-multiple -> upload nhiều file (field name = "files")
app.post("/upload-multiple", (req, res) => {
  const multi = upload.array("files", 20); // tối đa 20 file/ request (tùy chỉnh)
  multi(req, res, (err) => {
    if (err) return res.status(400).json({ ok: false, message: err.message });
    if (!req.files || req.files.length === 0)
      return res
        .status(400)
        .json({
          ok: false,
          message: "No files uploaded (field name should be 'files')",
        });

    const files = req.files.map((f) => ({
      filename: f.filename,
      originalname: f.originalname,
      mimetype: f.mimetype,
      size: f.size,
      url: `/uploads/${encodeURIComponent(f.filename)}`,
    }));
    res.json({ ok: true, files });
  });
});

// GET /files -> danh sách tất cả file trong uploads (kèm mime, size, mtime)
app.get("/files", async (req, res) => {
  try {
    const files = await fs.promises.readdir(UPLOAD_DIR);
    const list = await Promise.all(
      files.map(async (f) => {
        const full = path.join(UPLOAD_DIR, f);
        const stat = await fs.promises.stat(full);
        const ext = path.extname(f);
        const mimeType = mime.lookup(ext) || "application/octet-stream";
        return {
          name: f,
          originalname: f, // vì ta giữ original trong filename tiền tố timestamp; nếu cần lưu original, cần DB hoặc meta
          size: stat.size,
          mtime: stat.mtime,
          mime: mimeType,
          url: `/uploads/${encodeURIComponent(f)}`,
        };
      })
    );
    res.json({ ok: true, files: list });
  } catch (err) {
    res
      .status(500)
      .json({ ok: false, message: "Read error", error: err.message });
  }
});

// (Tuỳ chọn) Xoá file
app.delete("/files/:name", (req, res) => {
  const name = req.params.name;
  // tránh path traversal
  if (name.includes(".."))
    return res.status(400).json({ ok: false, message: "Invalid filename" });
  const full = path.join(UPLOAD_DIR, name);
  fs.unlink(full, (err) => {
    if (err)
      return res
        .status(404)
        .json({
          ok: false,
          message: "File not found or delete error",
          error: err.message,
        });
    res.json({ ok: true, message: "Deleted", name });
  });
});

app.get("/my-ip", (req, res) => {
  const nets = os.networkInterfaces();
  const results = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === "IPv4" && !net.internal)
        results.push({ iface: name, ip: net.address });
    }
  }
  res.json({ ok: true, ips: results });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === "IPv4" && !net.internal)
        console.log(`👉 http://${net.address}:${PORT}`);
    }
  }
});
