// server.js
const express = require("express");
const session = require("express-session");
const bodyParser = require("body-parser");
const bcrypt = require("bcryptjs");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const helmet = require("helmet");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 10000;

// ===== Security Middleware =====
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "blob:"],
    },
  },
  crossOriginEmbedderPolicy: false
}));

// ===== File Upload Setup =====
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadsDir = path.join(__dirname, "uploads");
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const safeFilename = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_');
    cb(null, uniqueSuffix + '-' + safeFilename);
  }
});
const upload = multer({ 
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Solo immagini sono permesse'));
    }
  }
});

// ===== Session Store Setup =====
// Use proper session store for production
const FileStore = require('session-file-store')(session);
const sessionStore = new FileStore({
  path: path.join(__dirname, 'sessions'),
  ttl: 86400, // 24 hours
  retries: 0
});

// ===== Middleware =====
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

app.use(
  session({
    secret: process.env.SESSION_SECRET || "defaultsecret",
    resave: false,
    saveUninitialized: false,
    cookie: { 
      secure: process.env.NODE_ENV === 'production',
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    },
    store: sessionStore
  })
);

// Serve static files
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ===== Admin Credentials =====
const ADMIN_USER = {
  username: process.env.ADMIN_USERNAME || "Ilcaponinoz3313",
  passwordHash: bcrypt.hashSync(process.env.ADMIN_PASSWORD || "B4wio2qnppKaz1eFFnij29181f", 10),
};

// ===== Products JSON =====
const productsFile = path.join(__dirname, "products.json");

function loadProducts() {
  if (!fs.existsSync(productsFile)) fs.writeFileSync(productsFile, "[]");
  try {
    return JSON.parse(fs.readFileSync(productsFile, 'utf8'));
  } catch (e) {
    console.error("Error loading products:", e);
    return [];
  }
}

function saveProducts(products) {
  fs.writeFileSync(productsFile, JSON.stringify(products, null, 2));
}

// ===== Auth Middleware =====
function requireAuth(req, res, next) {
  if (!req.session.user || req.session.user.username !== ADMIN_USER.username) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

// ===== Routes =====
// Serve admin.html at /admin route
app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

// Serve login.html at /login route
app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "login.html"));
});

// Serve index.html for root route
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ===== Login Route with 10-second delay on wrong credentials =====
app.post("/login", async (req, res) => {
  const { username, password } = req.body;

  if (
    username === ADMIN_USER.username &&
    bcrypt.compareSync(password, ADMIN_USER.passwordHash)
  ) {
    req.session.user = { username: ADMIN_USER.username };
    return res.json({ success: true });
  } else {
    // Delay 10 seconds before responding on failed login
    setTimeout(() => {
      res.status(401).json({ error: "Invalid username or password" });
    }, 10000);
  }
});

// Check authentication status
app.get("/auth/status", (req, res) => {
  if (req.session.user) res.json({ authenticated: true });
  else res.json({ authenticated: false });
});

// Logout
app.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ success: true });
  });
});

// ===== Products API =====
app.get("/products", (req, res) => res.json(loadProducts()));
app.get("/api/products", (req, res) => res.json(loadProducts()));

// ===== Admin product management =====
// Add product (used by admin.js)
app.post("/add-product", requireAuth, upload.array('images', 10), (req, res) => {
  try {
    const products = loadProducts();
    const { name, description } = req.body;
    const images = req.files ? req.files.map(file => `/uploads/${file.filename}`) : [];
    const newProduct = { id: Date.now(), name, description, images };
    products.push(newProduct);
    saveProducts(products);
    res.json({ message: "Prodotto aggiunto con successo!", product: newProduct });
  } catch (error) {
    console.error("Error adding product:", error);
    res.status(500).json({ error: "Errore interno del server" });
  }
});

// Update product (used by admin.js)
app.post("/update-product/:id", requireAuth, upload.array('newImages', 10), (req, res) => {
  try {
    const products = loadProducts();
    const index = products.findIndex(p => p.id == req.params.id);
    if (index === -1) return res.status(404).json({ error: "Prodotto non trovato" });

    const { name, description } = req.body;
    const newImages = req.files ? req.files.map(file => `/uploads/${file.filename}`) : [];
    
    // Update product data
    products[index].name = name;
    products[index].description = description;
    
    // Add new images to existing ones
    if (newImages.length > 0) {
      products[index].images = [...products[index].images, ...newImages];
    }

    saveProducts(products);
    res.json({ message: "Prodotto aggiornato con successo!", product: products[index] });
  } catch (error) {
    console.error("Error updating product:", error);
    res.status(500).json({ error: "Errore interno del server" });
  }
});

// Delete product (used by admin.js)
app.delete("/delete-product/:id", requireAuth, (req, res) => {
  try {
    const products = loadProducts();
    const index = products.findIndex(p => p.id == req.params.id);
    if (index === -1) return res.status(404).json({ error: "Prodotto non trovato" });

    const deleted = products.splice(index, 1);
    saveProducts(products);
    res.json({ message: "Prodotto eliminato con successo!", deleted: deleted[0] });
  } catch (error) {
    console.error("Error deleting product:", error);
    res.status(500).json({ error: "Errore interno del server" });
  }
});

// Remove image (used by admin.js)
app.delete("/remove-image/:productId/:imageIndex", requireAuth, (req, res) => {
  try {
    const products = loadProducts();
    const index = products.findIndex(p => p.id == req.params.productId);
    if (index === -1) return res.status(404).json({ error: "Prodotto non trovato" });

    const imageIndex = parseInt(req.params.imageIndex);
    if (isNaN(imageIndex) || imageIndex < 0 || imageIndex >= products[index].images.length) {
      return res.status(400).json({ error: "Indice immagine non valido" });
    }

    products[index].images.splice(imageIndex, 1);
    saveProducts(products);

    res.json({ message: "Immagine rimossa con successo!" });
  } catch (error) {
    console.error("Error removing image:", error);
    res.status(500).json({ error: "Errore interno del server" });
  }
});

// API routes (for potential future use)
app.post("/api/products", requireAuth, upload.array('images', 10), (req, res) => {
  try {
    const products = loadProducts();
    const { name, description } = req.body;
    const images = req.files ? req.files.map(file => `/uploads/${file.filename}`) : [];
    const newProduct = { id: Date.now(), name, description, images };
    products.push(newProduct);
    saveProducts(products);
    res.json(newProduct);
  } catch (error) {
    console.error("Error adding product:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.put("/api/products/:id", requireAuth, upload.array('images', 10), (req, res) => {
  try {
    const products = loadProducts();
    const index = products.findIndex(p => p.id == req.params.id);
    if (index === -1) return res.status(404).json({ error: "Product not found" });

    const { name, description } = req.body;
    const newImages = req.files ? req.files.map(file => `/uploads/${file.filename}`) : [];
    const existingImages = products[index].images || [];
    products[index] = { ...products[index], name, description, images: [...existingImages, ...newImages] };

    saveProducts(products);
    res.json(products[index]);
  } catch (error) {
    console.error("Error updating product:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.delete("/api/products/:id", requireAuth, (req, res) => {
  const products = loadProducts();
  const index = products.findIndex(p => p.id == req.params.id);
  if (index === -1) return res.status(404).json({ error: "Product not found" });

  const deleted = products.splice(index, 1);
  saveProducts(products);
  res.json({ success: true, deleted: deleted[0] });
});

app.delete("/api/products/:id/images/:imageIndex", requireAuth, (req, res) => {
  const products = loadProducts();
  const index = products.findIndex(p => p.id == req.params.id);
  if (index === -1) return res.status(404).json({ error: "Product not found" });

  const imageIndex = parseInt(req.params.imageIndex);
  if (isNaN(imageIndex) || imageIndex < 0 || imageIndex >= products[index].images.length) {
    return res.status(400).json({ error: "Invalid image index" });
  }

  products[index].images.splice(imageIndex, 1);
  saveProducts(products);

  res.json({ success: true, message: "Image removed successfully" });
});

// Error handling middleware
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File troppo grande. Dimensione massima: 10MB' });
    }
  }
  console.error('Error:', error);
  res.status(500).json({ error: 'Errore interno del server' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint non trovato' });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});