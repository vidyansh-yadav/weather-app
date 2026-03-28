// routes/seo.js
const path = require('path');   // <-- ADDED

// Placeholder: implement if you have a real weather fetch function
async function getWeatherData(city) {
    // Example: fetch from OpenWeatherMap
    // const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=YOUR_KEY`);
    // return await response.json();
    return { name: city }; // dummy
}

module.exports = (app) => {
    // Dynamic meta tags for better SEO
    app.get('/city/:city/:country?', async (req, res) => {
        try {
            const { city, country } = req.params;
            const weatherData = await getWeatherData(city);
            
            res.sendFile(path.join(__dirname, '../public/index.html'), {
                headers: {
                    'Cache-Control': 'public, max-age=3600'
                }
            });
        } catch (error) {
            res.redirect('/');
        }
    });
};

// middleware/seo.js - SEO middleware
const seoMiddleware = (req, res, next) => {
    let metaTags = {
        title: 'WeatherSphere - Advanced Weather Dashboard',
        description: 'Get accurate weather forecasts, real-time updates, and advanced weather analytics for cities worldwide. Free weather API and interactive maps.',
        keywords: 'weather, forecast, temperature, rain, humidity, wind speed, weather app, weather dashboard, weather API',
        ogImage: 'https://weathersphere.com/images/og-image.jpg',
        ogUrl: `https://weathersphere.com${req.url}`,
        twitterCard: 'summary_large_image'
    };
    
    if (req.url.includes('/city/')) {
        const city = req.url.split('/')[2];
        metaTags.title = `${city} Weather - Live Updates & Forecast | WeatherSphere`;
        metaTags.description = `Real-time weather updates for ${city}. Temperature, humidity, wind speed, and 5-day forecast. Accurate weather data for ${city}.`;
    }
    
    res.locals.metaTags = metaTags;
    next();
};

app.use(seoMiddleware);