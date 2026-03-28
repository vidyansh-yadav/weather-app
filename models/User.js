// models/User.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: [true, 'Username is required'],
        unique: true,
        trim: true,
        minlength: [3, 'Username must be at least 3 characters'],
        maxlength: [30, 'Username cannot exceed 30 characters']
    },
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true,
        lowercase: true,
        trim: true,
        match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
    },
    password: {
        type: String,
        required: [true, 'Password is required'],
        minlength: [6, 'Password must be at least 6 characters']
    },
    profilePicture: {
        type: String,
        default: '/images/default-avatar.png'
    },
    location: {
        city: { type: String, default: 'New Delhi' },
        country: { type: String, default: 'India' },
        lat: Number,
        lon: Number,
        timezone: String
    },
    preferences: {
        units: {
            type: String,
            enum: ['metric', 'imperial'],
            default: 'metric'
        },
        cities: [{
            name: String,
            country: String,
            lat: Number,
            lon: Number,
            isFavorite: { type: Boolean, default: true },
            addedAt: { type: Date, default: Date.now }
        }],
        notifications: {
            email: { type: Boolean, default: true },
            push: { type: Boolean, default: false },
            weather: { type: Boolean, default: true }
        },
        theme: {
            type: String,
            enum: ['light', 'dark', 'auto'],
            default: 'light'
        },
        language: {
            type: String,
            enum: ['en', 'hi', 'es', 'fr', 'de'],
            default: 'en'
        }
    },
    activity: {
        lastLogin: Date,
        lastActive: Date,
        searchHistory: [{
            query: String,
            city: String,
            country: String,
            timestamp: { type: Date, default: Date.now }
        }],
        savedLocations: [{
            name: String,
            country: String,
            lat: Number,
            lon: Number,
            timestamp: { type: Date, default: Date.now }
        }],
        weatherChecks: { type: Number, default: 0 }
    },
    stats: {
        totalSearches: { type: Number, default: 0 },
        favoriteCities: { type: Number, default: 0 },
        daysActive: { type: Number, default: 0 },
        lastActiveDate: Date
    },
    donations: [{
        amount: Number,
        currency: { type: String, default: 'INR' },
        razorpayPaymentId: String,
        razorpayOrderId: String,
        status: { type: String, enum: ['pending', 'success', 'failed'], default: 'pending' },
        createdAt: { type: Date, default: Date.now }
    }],
    role: {
        type: String,
        enum: ['user', 'admin', 'moderator'],
        default: 'user'
    },
    isActive: {
        type: Boolean,
        default: true
    },
    lastPasswordChange: Date,
    passwordResetToken: String,
    passwordResetExpires: Date,
    emailVerified: {
        type: Boolean,
        default: false
    },
    emailVerificationToken: String,
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Index for better query performance
userSchema.index({ email: 1 });
userSchema.index({ username: 1 });
userSchema.index({ 'preferences.cities.name': 1 });

// Hash password before saving
userSchema.pre('save', async function(next) {
    if (!this.isModified('password')) return next();
    
    try {
        const salt = await bcrypt.genSalt(12);
        this.password = await bcrypt.hash(this.password, salt);
        this.lastPasswordChange = new Date();
        next();
    } catch (error) {
        next(error);
    }
});

// Update timestamp on save
userSchema.pre('save', function(next) {
    this.updatedAt = new Date();
    next();
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
    return await bcrypt.compare(candidatePassword, this.password);
};

// Generate password reset token
userSchema.methods.generatePasswordResetToken = function() {
    const resetToken = crypto.randomBytes(32).toString('hex');
    this.passwordResetToken = crypto
        .createHash('sha256')
        .update(resetToken)
        .digest('hex');
    this.passwordResetExpires = Date.now() + 3600000; // 1 hour
    return resetToken;
};

// Get public profile (remove sensitive data)
userSchema.methods.getPublicProfile = function() {
    const userObject = this.toObject();
    delete userObject.password;
    delete userObject.passwordResetToken;
    delete userObject.passwordResetExpires;
    delete userObject.emailVerificationToken;
    delete userObject.__v;
    return userObject;
};

module.exports = mongoose.model('User', userSchema);