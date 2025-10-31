const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const os = require("os");
const mime = require("mime-types");

const UPLOAD_DIR = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

const app = express();
const PORT = process.env.PORT || 3000;

app.use("/uploads", express.static(UPLOAD_DIR));
app.use(express.static(path.join(__dirname, "public")));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, file.originalname),
});
const upload = multer({
  storage,
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== ".apk") return cb(new Error("Only .apk allowed"));
    cb(null, true);
  },
}).single("apk");

app.post("/upload", (req, res) => {
  upload(req, res, (err) => {
    if (err) return res.status(400).json({ ok: false, message: err.message });
    if (!req.file)
      return res.status(400).json({ ok: false, message: "No file uploaded" });
    res.json({
      ok: true,
      filename: req.file.filename,
      url: `/uploads/${encodeURIComponent(req.file.filename)}`,
    });
  });
});

app.get("/files", (req, res) => {
  fs.readdir(UPLOAD_DIR, (err, files) => {
    if (err) return res.status(500).json({ ok: false, message: "Read error" });
    const list = files
      .filter((f) => path.extname(f) === ".apk")
      .map((f) => {
        const stat = fs.statSync(path.join(UPLOAD_DIR, f));
        return {
          name: f,
          size: stat.size,
          url: `/uploads/${encodeURIComponent(f)}`,
        };
      });
    res.json({ ok: true, files: list });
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
