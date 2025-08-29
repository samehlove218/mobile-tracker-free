require('dotenv').config();
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const bodyParser = require('body-parser');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(bodyParser.json());

// Serve static files for the frontend
app.use(express.static(path.join(__dirname, '../frontend')));

// --- Database Connection ---
const dbUri = process.env.DB_URI;
if (!dbUri) {
  console.error('Error: DB_URI is not defined in .env file');
  process.exit(1);
}

mongoose.connect(dbUri, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => {
    console.log('Successfully connected to MongoDB Atlas');
    createDefaultAdmin();
  })
  .catch(err => {
    console.error('Database connection error:', err);
    process.exit(1);
  });

// --- Mongoose Schemas and Models ---

const UserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', UserSchema);

const DeviceSchema = new mongoose.Schema({
  deviceId: { type: String, required: true, unique: true },
  deviceName: String,
  deviceModel: String,
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lastSeen: { type: Date, default: Date.now },
  createdAt: { type: Date, default: Date.now }
});
const Device = mongoose.model('Device', DeviceSchema);

const MessageSchema = new mongoose.Schema({
  deviceId: { type: String, required: true },
  messageType: String,
  sender: String,
  recipient: String,
  content: String,
  timestamp: Date,
  createdAt: { type: Date, default: Date.now }
});
const Message = mongoose.model('Message', MessageSchema);

const RecordingSchema = new mongoose.Schema({
  deviceId: { type: String, required: true },
  fileName: String,
  duration: Number,
  timestamp: { type: Date, default: Date.now }
});
const Recording = mongoose.model('Recording', RecordingSchema);

// --- Create Default Admin User ---
async function createDefaultAdmin() {
  try {
    const hashedPassword = bcrypt.hashSync('admin123', 10);
    await User.findOneAndUpdate(
      { username: 'admin' },
      {
        $setOnInsert: {
          username: 'admin',
          password: hashedPassword,
          email: 'admin@mobile-tracker-free.com'
        }
      },
      { upsert: true, new: true }
    );
    console.log('Admin user checked/created successfully.');
  } catch (error) {
    console.error('Error creating default admin user:', error);
  }
}

// --- Authentication Middleware ---
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.sendStatus(401);

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
};

// --- API Routes ---

app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username });
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Incorrect username or password' });
    }
    const token = jwt.sign({ id: user._id, username: user.username }, process.env.JWT_SECRET);
    res.json({ token, user: { id: user._id, username: user.username, email: user.email } });
  } catch (error) {
    res.status(500).json({ error: 'Database error' });
  }
});

app.get('/api/devices', authenticateToken, async (req, res) => {
  try {
    const devices = await Device.find({ userId: req.user.id });
    res.json(devices);
  } catch (error) {
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/api/data', async (req, res) => {
  try {
    const { deviceId, dataType, data } = req.body;
    
    // Save data based on type
    if (dataType === 'message') {
      await new Message({
        deviceId: deviceId,
        messageType: data.type,
        sender: data.sender,
        recipient: data.recipient,
        content: data.content,
        timestamp: data.timestamp
      }).save();
    } else if (dataType === 'recording') {
      await new Recording({
        deviceId: deviceId,
        fileName: data.fileName,
        duration: data.duration
      }).save();
    }
    
    io.emit('newData', { deviceId, dataType, data });
    res.json({ success: true, message: 'Data received successfully' });
  } catch (error) {
    console.error('Error processing data:', error);
    res.status(500).json({ success: false, message: 'Error processing data' });
  }
});

app.get('/download/android-app', (req, res) => {
    const file = path.join(__dirname, '../android-app/app/build/outputs/apk/release/app-release.apk');
    res.download(file, 'mobile-tracker-free.apk', (err) => {
        if (err) {
            console.error('Error downloading the file:', err);
            res.status(500).send('Could not download the file. It may not have been built yet.');
        }
    });
});

// --- Socket.io Connection Handling ---
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('registerDevice', async (deviceData) => {
    try {
      const device = await Device.findOneAndUpdate(
        { deviceId: deviceData.deviceId },
        {
          deviceName: deviceData.name,
          deviceModel: deviceData.model,
          userId: deviceData.userId,
          lastSeen: Date.now()
        },
        { upsert: true, new: true }
      );
      socket.join(device.deviceId);
      console.log('Device registered:', device.deviceId);

      const devices = await Device.find({ userId: deviceData.userId });
      io.emit('deviceUpdate', devices);
    } catch (error) {
      console.error('Error registering device:', error);
    }
  });

  socket.on('command', (data) => {
    const { targetDeviceId, command } = data;
    console.log(`Command received for ${targetDeviceId}:`, command);
    io.to(targetDeviceId).emit('command', { command });
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});