// whatsapp-bot.js
const express = require('express');
const twilio = require('twilio');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 8080;

// Environment variables
const WEATHER_API_URL = process.env.WEATHER_API_URL || 'YOUR_CLOUD_RUN_URL';
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;

// Middleware
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Validate Twilio requests (security)
const validateTwilioRequest = (req, res, next) => {
  if (process.env.NODE_ENV === 'development') {
    return next();
  }
  
  const twilioSignature = req.headers['x-twilio-signature'];
  const url = `https://${req.headers.host}${req.url}`;
  
  if (twilio.validateRequest(TWILIO_AUTH_TOKEN, twilioSignature, url, req.body)) {
    next();
  } else {
    res.status(403).send('Forbidden');
  }
};

// Fetch weather from your Cloud Run service
async function getWeather() {
  try {
    const response = await axios.get(`${WEATHER_API_URL}/weather`);
    return response.data;
  } catch (error) {
    console.error('Error fetching weather:', error.message);
    return null;
  }
}

// Format weather data for WhatsApp
function formatWeatherMessage(weather) {
  if (!weather) {
    return '❌ Sorry, I couldn\'t fetch the weather data right now. Please try again later.';
  }

  const emoji = getWeatherEmoji(weather.condition);
  
  return `${emoji} *Weather in ${weather.location}*

🌡️ Temperature: ${weather.temperature}
💧 Humidity: ${weather.humidity}
💨 Wind Speed: ${weather.windSpeed}
☁️ Condition: ${weather.condition}

_Updated: ${new Date(weather.timestamp).toLocaleString('en-NZ', { timeZone: 'Pacific/Auckland' })}_`;
}

// Get emoji based on weather condition
function getWeatherEmoji(condition) {
  const lower = condition.toLowerCase();
  if (lower.includes('clear')) return '☀️';
  if (lower.includes('cloud')) return '☁️';
  if (lower.includes('rain')) return '🌧️';
  if (lower.includes('storm') || lower.includes('thunder')) return '⛈️';
  if (lower.includes('snow')) return '❄️';
  if (lower.includes('fog')) return '🌫️';
  if (lower.includes('drizzle')) return '🌦️';
  return '🌤️';
}

// Parse user intent from message
function parseIntent(message) {
  const lower = message.toLowerCase().trim();
  
  const weatherKeywords = ['weather', 'temp', 'temperature', 'rain', 'sunny', 'forecast', 'climate', 'hot', 'cold', 'wind'];
  const greetings = ['hi', 'hello', 'hey', 'morning', 'afternoon', 'evening'];
  const help = ['help', 'commands', 'what can you do'];
  
  if (help.some(word => lower.includes(word))) {
    return 'help';
  }
  
  if (greetings.some(word => lower === word || lower.startsWith(word + ' '))) {
    return 'greeting';
  }
  
  if (weatherKeywords.some(word => lower.includes(word))) {
    return 'weather';
  }
  
  return 'unknown';
}

// Main webhook endpoint
app.post('/whatsapp', validateTwilioRequest, async (req, res) => {
  const incomingMsg = req.body.Body || '';
  const from = req.body.From;
  
  console.log(`Message from ${from}: ${incomingMsg}`);
  
  const intent = parseIntent(incomingMsg);
  let responseMsg = '';
  
  switch (intent) {
    case 'weather':
      const weather = await getWeather();
      responseMsg = formatWeatherMessage(weather);
      break;
      
    case 'greeting':
      responseMsg = '👋 Hey there! I\'m your weather bot.\n\nAsk me about the weather in Auckland anytime!';
      break;
      
    case 'help':
      responseMsg = `🤖 *Weather Bot Help*

I can tell you the current weather in Auckland!

Just ask me things like:
• "What's the weather?"
• "How's the temperature?"
• "Is it raining?"
• "Weather please"

I'm always here to help! 🌤️`;
      break;
      
    default:
      responseMsg = '🤔 I\'m not sure what you\'re asking. Try:\n\n• "weather" - Get current weather\n• "help" - See what I can do';
  }
  
  // Send Twilio response
  const twiml = new twilio.twiml.MessagingResponse();
  twiml.message(responseMsg);
  
  res.type('text/xml');
  res.send(twiml.toString());
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    weatherApiUrl: WEATHER_API_URL 
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'WhatsApp Weather Bot',
    endpoints: {
      '/whatsapp': 'POST - WhatsApp webhook',
      '/health': 'GET - Health check'
    }
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`WhatsApp bot running on port ${PORT}`);
  console.log(`Weather API: ${WEATHER_API_URL}`);
});

module.exports = app;