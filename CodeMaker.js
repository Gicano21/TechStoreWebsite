const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require('path');

const DB_PATH = path.join(__dirname, 'database.json');

const app = express();
app.use(cors());
app.use(express.json());

const requests = []; // Our "database"

app.post("/register", (req, res) => {
  try {
    const { Email } = req.body;
    const code = (Math.floor(Math.random() * 9000) + 1000).toString();
    const id = requests.length + 1;

    // Standardized object structure
    const data = {
      id: id,
      type: "code",
      Email: Email,
      code: code
    };

    requests.push(data);
    res.json({ message: "Verification code generated", code: code });
    console.log(`Queued verification for: ${Email} Code ${code}`);
  } catch (error) {
    res.status(500).json({ error: "Failed to queue request" });
  }
});

app.post("/feedback", (req, res) => {
  try {
    const { Subject, Name, Message, Email } = req.body;
    const id = requests.length + 1;

    const data = {
      id: id,
      type: "feedback",
      Subject,
      Name,
      Message,
      Email
    };

    requests.push(data);
    res.json({ message: "Feedback queued" });
  } catch (error) {
    res.status(500).json({ error: "Failed to queue feedback" });
  }
});

// Endpoint for EmailSender to poll
app.get("/getRequests", (req, res) => {
  res.json(requests);
});

// --- Database Helpers ---

// Initialize JSON file if it doesn't exist
if (!fs.existsSync(DB_PATH)) {
  fs.writeFileSync(DB_PATH, JSON.stringify({ users: [], version: "1.0.0" }, null, 2));
}

// Database Read/Write Helpers
const readDB = () => JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
const writeDB = (data) => fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
const generateUserId = () => `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

// --- Routes ---

// Get all users (Debug)
app.get('/api/users', (req, res) => {
  res.json(readDB().users);
});

// Search user by email or username
app.get('/api/users/search', (req, res) => {
  const db = readDB();
  const { email, username } = req.query;
  
  const user = db.users.find(u => {
    if (email && u.email.toLowerCase() === email.toLowerCase()) return true;
    if (username && u.username.toLowerCase() === username.toLowerCase()) return true;
    return false;
  });
  
  user ? res.json(user) : res.status(404).json(null);
});

// Create User
app.post('/api/users', (req, res) => {
  const db = readDB();
  const { username, email, password } = req.body;
  
  const exists = db.users.find(u => u.email.toLowerCase() === email.toLowerCase() || u.username.toLowerCase() === username.toLowerCase());
  if (exists) return res.status(400).json({ error: "User exists" });

  const newUser = { id: generateUserId(), username, email: email.toLowerCase(), password, createdAt: new Date().toISOString(), cart: [] };
  db.users.push(newUser);
  writeDB(db);
  res.json(newUser);
});

// Authenticate
app.post('/api/auth', (req, res) => {
  const user = readDB().users.find(u => u.email.toLowerCase() === req.body.email.toLowerCase() && u.password === req.body.password);
  user ? res.json(user) : res.status(401).json(null);
});

// Get User by ID
app.get('/api/users/:id', (req, res) => {
  const user = readDB().users.find(u => u.id === req.params.id);
  user ? res.json(user) : res.status(404).json(null);
});

// Update User
app.patch('/api/users/:id', (req, res) => {
  const db = readDB();
  const index = db.users.findIndex(u => u.id === req.params.id);
  if (index === -1) return res.status(404).send();
  
  db.users[index] = { ...db.users[index], ...req.body, id: db.users[index].id, createdAt: db.users[index].createdAt };
  writeDB(db);
  res.json(db.users[index]);
});

// Delete User
app.delete('/api/users/:id', (req, res) => {
  const db = readDB();
  const initialLength = db.users.length;
  db.users = db.users.filter(u => u.id !== req.params.id);
  if (db.users.length === initialLength) return res.status(404).send();
  writeDB(db);
  res.json({ success: true });
});

// Add to Cart
app.post('/api/users/:id/cart', (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).send();

  const item = req.body;
  const existingItem = user.cart.find(i => i.id === item.id);
  
  if (existingItem) existingItem.quantity += item.quantity;
  else user.cart.push(item);

  writeDB(db);
  res.json({ success: true });
});

// Update Cart Item Quantity
app.patch('/api/users/:id/cart/:itemId', (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).send();

  const item = user.cart.find(i => i.id == req.params.itemId);
  if (!item) return res.status(404).send();
  
  item.quantity = req.body.quantity;
  writeDB(db);
  res.json({ success: true });
});

// Remove from Cart
app.delete('/api/users/:id/cart/:itemId', (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).send();
  
  user.cart = user.cart.filter(i => i.id != req.params.itemId);
  writeDB(db);
  res.json({ success: true });
});

// Clear Entire Cart
app.delete('/api/users/:id/cart', (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).send();
  
  user.cart = [];
  writeDB(db);
  res.json({ success: true });
});

// Clear Database (Debug)
app.post('/api/database/clear', (req, res) => {
  writeDB({ users: [], version: "1.0.0" });
  res.json({ success: true });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on port ${PORT}`);
});