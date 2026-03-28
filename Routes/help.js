// routes/help.js
module.exports = (app) => {
    app.get('/help', (req, res) => {
        res.sendFile(path.join(__dirname, '../views/help.html'));
    });

    app.get('/help/topic/:topic', (req, res) => {
        res.sendFile(path.join(__dirname, '../views/help-topic.html'));
    });

    app.post('/api/help/contact', async (req, res) => {
        try {
            const { name, email, subject, message } = req.body;
            
            // Save to database or send email
            // Implement your contact form logic here
            
            res.json({ success: true, message: 'Message sent successfully' });
        } catch (error) {
            res.status(500).json({ error: 'Failed to send message' });
        }
    });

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
};