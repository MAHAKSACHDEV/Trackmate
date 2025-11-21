const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// JWT Secret (Change this in production)
const JWT_SECRET = "trackmate_secret_key_123"; 

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();
const morgan = require("morgan");
const winston = require("winston");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// MongoDB Connection
mongoose.connect("mongodb://127.0.0.1:27017/Trackmate", {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log("✅ MongoDB Connected"))
.catch((err) => console.error("❌ MongoDB Error:", err));

// --- SCHEMAS ---

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true }
});
const User = mongoose.model("User", userSchema);

const courseSchema = new mongoose.Schema({
    name: { type: String, required: true },
    description: String,
    duration: Number
});
const Course = mongoose.model("Course", courseSchema);

const studentSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: String,
    course: String, 
    enrollmentDate: String,
    feesPaid: { type: Boolean, default: false },
    status: { type: String, default: "active" }
});
const Student = mongoose.model("Student", studentSchema);

const attendanceSchema = new mongoose.Schema({
    studentId: String, courseId: String, date: String, status: String
});
attendanceSchema.index({ studentId: 1, courseId: 1, date: 1 }, { unique: true });
const Attendance = mongoose.model("Attendance", attendanceSchema);

const resultSchema = new mongoose.Schema({
    studentId: String, examName: String, marks: Number, totalMarks: Number, grade: String
});
const Result = mongoose.model("Result", resultSchema);

// --- NEW: PRESENTATION SCHEMA ---
const presentationSchema = new mongoose.Schema({
    studentId: String,
    topic: String,
    date: String,
    status: { type: String, enum: ['Pending', 'Completed'], default: 'Pending' }
});
const Presentation = mongoose.model("Presentation", presentationSchema);


// --- ROUTES ---

// Auth
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: "User already exists" });
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const newUser = new User({ name, email, password: hashedPassword });
    await newUser.save();
    res.status(201).json({ message: "User registered" });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "Invalid credentials" });
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: "Invalid credentials" });
    const token = jwt.sign({ id: user._id }, JWT_SECRET);
    res.json({ token, user: { name: user.name, email: user.email } });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// Standard Routes
app.get('/api/courses', async (req, res) => { res.json(await Course.find()); });
app.post('/api/courses', async (req, res) => { await new Course(req.body).save(); res.json({msg:"Saved"}); });
app.delete('/api/courses/:id', async (req, res) => { await Course.findByIdAndDelete(req.params.id); res.json({msg:"Deleted"}); });

app.get('/api/students', async (req, res) => {
    const students = await Student.find().sort({_id:-1});
    const courses = await Course.find();
    const courseMap = {}; courses.forEach(c => courseMap[c._id] = c.name);
    const data = students.map(s => ({ ...s._doc, courseName: courseMap[s.course] || 'Unknown' }));
    res.json(data);
});
app.post('/api/students', async (req, res) => { await new Student(req.body).save(); res.json({msg:"Saved"}); });
app.put('/api/students/:id', async (req, res) => { await Student.findByIdAndUpdate(req.params.id, req.body); res.json({msg:"Updated"}); });
app.delete('/api/students/:id', async (req, res) => { await Student.findByIdAndDelete(req.params.id); res.json({msg:"Deleted"}); });

app.get('/api/attendance', async (req, res) => {
    const { courseId, date } = req.query;
    res.json(await Attendance.find({ courseId, date }));
});
app.post('/api/attendance', async (req, res) => {
    const { studentId, courseId, date, status } = req.body;
    await Attendance.findOneAndUpdate({ studentId, courseId, date }, { status }, { upsert: true });
    res.json({ success: true });
});

app.get('/api/results', async (req, res) => {
    const results = await Result.find();
    const students = await Student.find();
    const sMap = {}; students.forEach(s => sMap[s._id] = s.name);
    const data = results.map(r => ({ ...r._doc, studentName: sMap[r.studentId] || 'Unknown' }));
    res.json(data);
});
app.post('/api/results', async (req, res) => { await new Result(req.body).save(); res.json({msg:"Saved"}); });

// --- NEW: PRESENTATION ROUTES ---
app.get('/api/presentations', async (req, res) => {
    const presentations = await Presentation.find().sort({ date: 1 });
    const students = await Student.find();
    const sMap = {}; students.forEach(s => sMap[s._id] = s.name);
    const data = presentations.map(p => ({ ...p._doc, studentName: sMap[p.studentId] || 'Unknown' }));
    res.json(data);
});

app.post('/api/presentations', async (req, res) => {
    await new Presentation(req.body).save();
    res.json({msg:"Saved"});
});

app.put('/api/presentations/:id', async (req, res) => {
    await Presentation.findByIdAndUpdate(req.params.id, req.body);
    res.json({msg:"Updated"});
});

// Stats
app.get('/api/dashboard/stats', async (req, res) => {
    const totalStudents = await Student.countDocuments();
    const activeCourses = await Course.countDocuments();
    const feesPending = await Student.countDocuments({ feesPaid: false });
    const presentationsPending = await Presentation.countDocuments({ status: 'Pending' });
    res.json({ totalStudents, activeCourses, feesPending, presentationsPending, successRate: 95 });
});

const PORT = 3000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));