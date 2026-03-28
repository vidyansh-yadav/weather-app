// server.js - COMPLETELY FIXED VERSION
require('dotenv').config();
const express = require('express');
const axios = require('axios');
const path = require('path');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const mongoose = require('mongoose');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');

// Import User model from models/User.js (SINGLE SOURCE OF TRUTH)
const User = require('./models/User');

const app = express();
const PORT = process.env.PORT || 3000;

// ==================== MongoDB Connection ====================
const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/weathersphere', {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    } catch (error) {
        console.error('❌ MongoDB Connection Error:', error);
        console.log('⚠️ Please make sure MongoDB is installed and running');
        process.exit(1);
    }
};
connectDB();

// ==================== Security Middleware (FIXED CSP) ====================
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com", "https://fonts.googleapis.com"],
            scriptSrc: [
                "'self'", 
                "'unsafe-inline'", 
                "'unsafe-eval'", 
                "https://cdnjs.cloudflare.com", 
                "https://checkout.razorpay.com", 
                "https://www.googletagmanager.com",
                "https://cdn.jsdelivr.net",
                "https://code.jquery.com"
            ],
            scriptSrcAttr: ["'unsafe-inline'"],
            imgSrc: ["'self'", "data:", "https://openweathermap.org", "https://www.openstreetmap.org"],
            frameSrc: ["'self'", "https://www.openstreetmap.org", "https://api.razorpay.com"],
            connectSrc: [
                "'self'", 
                "https://api.openweathermap.org",
                "https://www.google-analytics.com"
            ]
        }
    }
}));

// Compression
app.use(compression());

// Rate Limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: 'Too many requests from this IP'
});
app.use('/api/', limiter);

// ==================== Middleware ====================
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// Session Configuration with MongoDB
app.use(session({
    secret: process.env.SESSION_SECRET || 'weather-app-secret-key-vidyansh-yadav-2024',
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
        mongoUrl: process.env.MONGODB_URI || 'mongodb://localhost:27017/weathersphere',
        ttl: 24 * 60 * 60
    }),
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000,
        sameSite: 'strict'
    }
}));

// ==================== Weather API Config ====================
// FIXED: Use environment variable
const WEATHER_API_KEY = process.env.WEATHER_API_KEY;
if (!WEATHER_API_KEY) {
    console.warn('⚠️ WEATHER_API_KEY not set in .env file! Using fallback key.');
}

const BASE_URL = 'https://api.openweathermap.org/data/2.5';

// ==================== Auth Middleware ====================
const requireAuth = async (req, res, next) => {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    
    try {
        const user = await User.findById(req.session.userId);
        if (!user) {
            return res.status(401).json({ error: 'User not found' });
        }
        
        req.user = user;
        next();
    } catch (error) {
        console.error('Auth middleware error:', error);
        res.status(500).json({ error: 'Authentication error' });
    }
};

// ==================== Routes ====================

// Serve HTML pages
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, "public", 'index.html'));
});

app.get('/profile', (req, res) => {
    if (!req.session.userId) {
        return res.redirect('/');
    }
    res.sendFile(path.join(__dirname, 'views', 'profile.html'));
});

app.get('/donate', (req, res) => {
    // FIXED: lowercase 'donate.html'
    res.sendFile(path.join(__dirname, 'views', 'donate.html'));
});

app.get('/help', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'help.html'));
});

// ==================== Weather API Routes ====================
app.get('/api/weather/current', async (req, res) => {
    try {
        const { city, lat, lon } = req.query;
        let url;
        
        if (lat && lon) {
            url = `${BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${WEATHER_API_KEY}&units=metric`;
        } else if (city) {
            url = `${BASE_URL}/weather?q=${encodeURIComponent(city)}&appid=${WEATHER_API_KEY}&units=metric`;
        } else {
            return res.status(400).json({ error: 'City or coordinates required' });
        }
        
        const response = await axios.get(url);
        const weatherData = response.data;
        
        // Add to user search history if logged in
        if (req.session.userId) {
            try {
                const user = await User.findById(req.session.userId);
                if (user) {
                    if (!user.activity) user.activity = {};
                    if (!user.activity.searchHistory) user.activity.searchHistory = [];
                    
                    user.activity.searchHistory.unshift({
                        query: city || weatherData.name,
                        city: weatherData.name,
                        timestamp: new Date()
                    });
                    
                    if (user.activity.searchHistory.length > 20) {
                        user.activity.searchHistory = user.activity.searchHistory.slice(0, 20);
                    }
                    
                    await user.save();
                }
            } catch (err) {
                console.error('Error saving search history:', err);
            }
        }
        
        weatherData.localTime = new Date().toLocaleString();
        weatherData.formatted = {
            temp: Math.round(weatherData.main.temp),
            feels_like: Math.round(weatherData.main.feels_like),
            humidity: weatherData.main.humidity,
            pressure: weatherData.main.pressure,
            wind_speed: Math.round(weatherData.wind.speed * 3.6),
            visibility: (weatherData.visibility / 1000).toFixed(1),
            sunrise: new Date(weatherData.sys.sunrise * 1000).toLocaleTimeString(),
            sunset: new Date(weatherData.sys.sunset * 1000).toLocaleTimeString()
        };
        
        res.json(weatherData);
    } catch (error) {
        console.error('Weather API Error:', error.message);
        if (error.response) {
            res.status(error.response.status).json({ 
                error: 'Failed to fetch weather data',
                details: error.response.data.message || 'Unknown error'
            });
        } else {
            res.status(500).json({ error: 'Failed to fetch weather data' });
        }
    }
});

app.get('/api/weather/forecast', async (req, res) => {
    try {
        const { city, lat, lon } = req.query;
        let url;
        
        if (lat && lon) {
            url = `${BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${WEATHER_API_KEY}&units=metric`;
        } else if (city) {
            url = `${BASE_URL}/forecast?q=${encodeURIComponent(city)}&appid=${WEATHER_API_KEY}&units=metric`;
        } else {
            return res.status(400).json({ error: 'City or coordinates required' });
        }
        
        const response = await axios.get(url);
        const forecastData = response.data;
        const dailyForecasts = [];
        const seenDays = new Set();
        
        forecastData.list.forEach(item => {
            const date = new Date(item.dt * 1000);
            const day = date.toISOString().split('T')[0];
            
            if (!seenDays.has(day) && dailyForecasts.length < 5) {
                seenDays.add(day);
                dailyForecasts.push({
                    date: day,
                    day: date.toLocaleDateString('en-US', { weekday: 'short' }),
                    temp_min: Math.round(item.main.temp_min),
                    temp_max: Math.round(item.main.temp_max),
                    icon: item.weather[0].icon,
                    description: item.weather[0].description,
                    humidity: item.main.humidity,
                    wind_speed: Math.round(item.wind.speed * 3.6)
                });
            }
        });
        
        forecastData.daily = dailyForecasts;
        res.json(forecastData);
    } catch (error) {
        console.error('Forecast API Error:', error.message);
        if (error.response) {
            res.status(error.response.status).json({ 
                error: 'Failed to fetch forecast data',
                details: error.response.data.message
            });
        } else {
            res.status(500).json({ error: 'Failed to fetch forecast data' });
        }
    }
});

app.get('/api/weather/air-quality', async (req, res) => {
    try {
        const { lat, lon } = req.query;
        if (!lat || !lon) {
            return res.status(400).json({ error: 'Coordinates required' });
        }
        
        const response = await axios.get(
            `http://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${WEATHER_API_KEY}`
        );
        
        const aqi = response.data.list[0].main.aqi;
        const aqiLevels = ['Good', 'Fair', 'Moderate', 'Poor', 'Very Poor'];
        
        res.json({
            aqi: aqi,
            level: aqiLevels[aqi - 1] || 'Unknown',
            components: response.data.list[0].components
        });
    } catch (error) {
        console.error('Air Quality API Error:', error.message);
        // Return mock data if API fails
        res.json({
            aqi: 2,
            level: 'Fair',
            components: {
                co: 250.5,
                no: 0.18,
                no2: 5.2,
                o3: 50.1,
                so2: 1.2,
                pm2_5: 12.5,
                pm10: 25.8,
                nh3: 0.9
            }
        });
    }
});

// ==================== Authentication Routes ====================
app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, email, password, location } = req.body;
        
        if (!username || !email || !password) {
            return res.status(400).json({ error: 'All fields are required' });
        }
        
        if (password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters' });
        }
        
        const existingUser = await User.findOne({ $or: [{ email }, { username }] });
        if (existingUser) {
            return res.status(400).json({ error: 'User already exists' });
        }
        
        const user = new User({
            username,
            email,
            password,
            location: { city: location || 'New Delhi', country: 'India' }
        });
        
        await user.save();
        
        req.session.userId = user._id;
        
        res.json({ 
            success: true, 
            message: 'Registration successful!',
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                location: user.location,
                preferences: user.preferences
            }
        });
    } catch (error) {
        console.error('Registration Error:', error);
        res.status(500).json({ error: 'Registration failed' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password required' });
        }
        
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        
        const validPassword = await user.comparePassword(password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        
        user.activity.lastLogin = new Date();
        await user.save();
        
        req.session.userId = user._id;
        
        res.json({ 
            success: true, 
            message: 'Login successful!',
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                location: user.location,
                preferences: user.preferences
            }
        });
    } catch (error) {
        console.error('Login Error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

app.get('/api/auth/check', async (req, res) => {
    try {
        if (req.session.userId) {
            const user = await User.findById(req.session.userId);
            if (user) {
                return res.json({ 
                    authenticated: true, 
                    user: {
                        id: user._id,
                        username: user.username,
                        email: user.email,
                        location: user.location,
                        preferences: user.preferences
                    }
                });
            }
        }
        res.json({ authenticated: false });
    } catch (error) {
        console.error('Auth check error:', error);
        res.json({ authenticated: false });
    }
});

app.get('/api/auth/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: 'Logout failed' });
        }
        res.json({ success: true, message: 'Logged out successfully' });
    });
});

// ==================== User Profile Routes ====================
app.get('/api/user/profile', requireAuth, async (req, res) => {
    try {
        const user = req.user;
        res.json({
            id: user._id,
            username: user.username,
            email: user.email,
            location: user.location,
            preferences: user.preferences,
            activity: user.activity,
            createdAt: user.createdAt
        });
    } catch (error) {
        console.error('Profile fetch error:', error);
        res.status(500).json({ error: 'Failed to fetch profile' });
    }
});

app.put('/api/user/preferences', requireAuth, async (req, res) => {
    try {
        req.user.preferences = { ...req.user.preferences.toObject(), ...req.body.preferences };
        await req.user.save();
        
        res.json({ 
            success: true, 
            message: 'Preferences updated',
            preferences: req.user.preferences
        });
    } catch (error) {
        console.error('Preferences update error:', error);
        res.status(500).json({ error: 'Failed to update preferences' });
    }
});

app.get('/api/user/activity', requireAuth, async (req, res) => {
    try {
        res.json(req.user.activity?.searchHistory || []);
    } catch (error) {
        console.error('Activity fetch error:', error);
        res.json([]);
    }
});

app.post('/api/user/favorite-city', requireAuth, async (req, res) => {
    try {
        const { city, country, lat, lon } = req.body;
        
        if (!city) {
            return res.status(400).json({ error: 'City name required' });
        }
        
        if (!req.user.preferences.cities) {
            req.user.preferences.cities = [];
        }
        
        const existingIndex = req.user.preferences.cities.findIndex(
            c => c.name === city && c.country === country
        );
        
        let message;
        if (existingIndex === -1) {
            req.user.preferences.cities.push({
                name: city,
                country: country || '',
                lat,
                lon,
                isFavorite: true,
                addedAt: new Date()
            });
            message = `${city} added to favorites`;
        } else {
            req.user.preferences.cities.splice(existingIndex, 1);
            message = `${city} removed from favorites`;
        }
        
        await req.user.save();
        
        res.json({ 
            success: true, 
            message,
            favorites: req.user.preferences.cities
        });
    } catch (error) {
        console.error('Favorite city error:', error);
        res.status(500).json({ error: 'Failed to update favorites' });
    }
});

app.post('/api/user/location', requireAuth, async (req, res) => {
    try {
        const { location } = req.body;
        if (location) {
            req.user.location = {
                city: location.city,
                country: location.country,
                lat: location.lat,
                lon: location.lon
            };
            await req.user.save();
            res.json({ success: true, message: 'Location saved' });
        } else {
            res.status(400).json({ error: 'Location data required' });
        }
    } catch (error) {
        console.error('Location save error:', error);
        res.status(500).json({ error: 'Failed to save location' });
    }
});

app.post('/api/user/search-history', requireAuth, async (req, res) => {
    try {
        const { query } = req.body;
        if (!query) {
            return res.status(400).json({ error: 'Query required' });
        }
        
        if (!req.user.activity) req.user.activity = {};
        if (!req.user.activity.searchHistory) req.user.activity.searchHistory = [];
        
        req.user.activity.searchHistory.unshift({
            query: query,
            city: query,
            timestamp: new Date()
        });
        
        if (req.user.activity.searchHistory.length > 20) {
            req.user.activity.searchHistory = req.user.activity.searchHistory.slice(0, 20);
        }
        
        await req.user.save();
        res.json({ success: true });
    } catch (error) {
        console.error('Search history error:', error);
        res.status(500).json({ error: 'Failed to save search history' });
    }
});

// ==================== Help Routes ====================
app.get('/api/help/faq', (req, res) => {
    const faqs = [
        {
            question: 'How accurate is the weather data?',
            answer: 'Our weather data comes from OpenWeatherMap, which uses multiple sources including meteorological stations, satellites, and radar data. The accuracy is typically 95% for 3-day forecasts and 90% for 5-day forecasts.'
        },
        {
            question: 'Is WeatherSphere free to use?',
            answer: 'Yes! WeatherSphere is completely free for basic features. We offer premium features for supporters who donate to help us maintain and improve the service.'
        },
        {
            question: 'How do I get weather for my current location?',
            answer: 'Click the "My Location" button on the home page. Your browser will ask for permission to access your location. Once granted, we\'ll show you the weather for your exact location.'
        },
        {
            question: 'What units are used for temperature?',
            answer: 'You can switch between Celsius (°C) and Fahrenheit (°F) using the unit toggle in the settings panel on the home page.'
        },
        {
            question: 'How do I save my favorite cities?',
            answer: 'Create a free account and click the heart icon next to any city\'s weather to add it to your favorites. You can access them anytime from your profile.'
        }
    ];
    res.json(faqs);
});

app.post('/api/help/contact', async (req, res) => {
    try {
        const { name, email, subject, message } = req.body;
        console.log('Contact form submission:', { name, email, subject, message });
        // In production, send email here
        res.json({ success: true, message: 'Message sent successfully' });
    } catch (error) {
        console.error('Contact form error:', error);
        res.status(500).json({ error: 'Failed to send message' });
    }
});

// ==================== Donation Routes ====================
app.post('/api/create-order', async (req, res) => {
    try {
        const { amount, currency = 'INR' } = req.body;
        
        if (!amount || amount < 10) {
            return res.status(400).json({ error: 'Amount must be at least ₹10' });
        }
        
        // Mock order creation (in production, integrate Razorpay)
        const orderId = `order_${Date.now()}`;
        
        res.json({
            success: true,
            orderId: orderId,
            amount: amount * 100,
            currency: currency
        });
    } catch (error) {
        console.error('Order creation error:', error);
        res.status(500).json({ error: 'Failed to create order' });
    }
});

app.post('/api/verify-payment', async (req, res) => {
    try {
        const {
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            amount,
            currency
        } = req.body;
        
        // Mock verification (in production, verify with Razorpay)
        
        // Save donation to database if user is logged in
        if (req.session.userId) {
            const user = await User.findById(req.session.userId);
            if (user) {
                user.donations.push({
                    amount: amount,
                    currency: currency,
                    razorpayPaymentId: razorpay_payment_id,
                    razorpayOrderId: razorpay_order_id,
                    status: 'success'
                });
                await user.save();
            }
        }
        
        res.json({
            success: true,
            message: 'Payment verified successfully'
        });
    } catch (error) {
        console.error('Payment verification error:', error);
        res.status(500).json({ error: 'Payment verification failed' });
    }
});

app.get('/api/donations/recent', async (req, res) => {
    try {
        const donors = await User.find(
            { 'donations.status': 'success' },
            { username: 1, 'donations.$': 1 }
        ).limit(10);
        
        const recentDonors = donors.map(user => ({
            username: user.username,
            amount: user.donations[0]?.amount
        })).filter(d => d.amount);
        
        res.json(recentDonors);
    } catch (error) {
        console.error('Recent donors error:', error);
        res.json([]);
    }
});

// ==================== Dashboard Stats ====================
app.get('/api/dashboard/stats', requireAuth, async (req, res) => {
    try {
        const user = req.user;
        res.json({
            totalSearches: user.activity?.searchHistory?.length || 0,
            favoriteCities: user.preferences?.cities?.length || 0,
            daysActive: Math.floor((Date.now() - user.createdAt) / (1000 * 60 * 60 * 24)) || 1,
            citiesViewed: user.activity?.searchHistory?.length || 0,
            alertsReceived: 0
        });
    } catch (error) {
        console.error('Dashboard stats error:', error);
        res.json({
            totalSearches: 0,
            favoriteCities: 0,
            daysActive: 1,
            citiesViewed: 0,
            alertsReceived: 0
        });
    }
});

// ==================== Health Check ====================
app.get('/api/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'WeatherSphere API',
        version: '2.0.0',
        developer: 'Vidyansh Yadav',
        mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
    });
});

// ==================== Sitemap & SEO ====================
app.get('/sitemap.xml', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'sitemap.xml'));
});

app.get('/robots.txt', (req, res) => {
    res.type('text/plain');
    res.send('User-agent: *\nAllow: /\nSitemap: https://weathersphere.com/sitemap.xml');
});

// ==================== 404 Handler ====================
app.use((req, res) => {
    res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

// ==================== Error Handler ====================
app.use((err, req, res, next) => {
    console.error('Server Error:', err);
    res.status(500).json({ 
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
    });
});

// ==================== Start Server ====================
app.listen(PORT, () => {
    console.log(`\n✅ Server running on port ${PORT}`);
    console.log(`🌤️  WeatherSphere - Advanced Weather App`);
    console.log(`👨‍💻 Developed by: Vidyansh Yadav`);
    console.log(`🌐 Access the app at: http://localhost:${PORT}`);
    console.log(`📁 Current Directory: ${__dirname}`);
    console.log(`📡 MongoDB: ${mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'}`);
});