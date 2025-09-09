// server.js
const express = require("express");
const session = require("express-session");
const bodyParser = require("body-parser");
const bcrypt = require("bcryptjs");
const path = require("path");
const fs = require("fs");
const multer = require("multer");

const app = express();
const PORT = process.env.PORT || 10000;

// ===== File Upload Setup =====
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadsDir = path.join(__dirname, "uploads");
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  }
});
const upload = multer({ 
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});

// ===== Middleware =====
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// ===== Session Setup - Fixed for Render.com =====
app.use(
  session({
    secret: process.env.SESSION_SECRET || "defaultsecret",
    resave: false, // Changed to false for better performance
    saveUninitialized: false,
    cookie: { 
      secure: false, // Keep false for Render
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
  })
);

// Serve static files - FIXED PATH
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ===== Admin Credentials =====
const ADMIN_USER = {
  username: "Ilcaponinoz3313",
  passwordHash: bcrypt.hashSync("B4wio2qnppKaz1eFFnij29181f", 10),
};

// ===== Products JSON =====
const productsFile = path.join(__dirname, "products.json");

function loadProducts() {
  if (!fs.existsSync(productsFile)) fs.writeFileSync(productsFile, "[]");
  try {
    return JSON.parse(fs.readFileSync(productsFile));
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
// Serve index.html for root route - MOVED TO TOP
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Serve admin.html at /admin route
app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

// Serve login.html at /login route
app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "login.html"));
});

// ===== Login Route with 10-second delay on wrong credentials =====
app.post("/login", async (req, res) => {
  const { username, password } = req.body;

  if (
    username === ADMIN_USER.username &&
    bcrypt.compareSync(password, ADMIN_USER.passwordHash)
  ) {
    req.session.user = { username: ADMIN_USER.username };
    console.log("Login successful for user:", username);
    return res.json({ success: true });
  } else {
    console.log("Failed login attempt for user:", username);
    // Delay 10 seconds before responding on failed login
    setTimeout(() => {
      res.status(401).json({ error: "Invalid username or password" });
    }, 10000);
  }
});

// Check authentication status
app.get("/auth/status", (req, res) => {
  console.log("Auth status check - User:", req.session.user);
  if (req.session.user) res.json({ authenticated: true });
  else res.json({ authenticated: false });
});

// Logout
app.post("/logout", (req, res) => {
  console.log("Logout for user:", req.session.user);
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

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});