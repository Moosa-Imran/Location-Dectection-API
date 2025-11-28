const express = require('express');
const axios = require('axios');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Utility function to validate IP address
function isValidIP(ip) {
  const ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  const ipv6Regex = /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;
  
  return ipv4Regex.test(ip) || ipv6Regex.test(ip);
}

// Function to get client IP address
function getClientIP(req) {
  return req.headers['x-forwarded-for']?.split(',')[0] || 
         req.headers['x-real-ip'] || 
         req.connection.remoteAddress || 
         req.socket.remoteAddress ||
         (req.connection.socket ? req.connection.socket.remoteAddress : null) ||
         req.ip;
}

// Function to fetch location data from multiple sources
async function getLocationData(ip) {
  const services = [
    {
      name: 'ip-api.com',
      url: `http://ip-api.com/json/${ip}?fields=status,message,country,countryCode,region,regionName,city,lat,lon,timezone,isp,org,as,query`,
      transform: (data) => ({
        success: data.status === 'success',
        ip: data.query,
        country: data.country,
        countryCode: data.countryCode,
        region: data.regionName,
        city: data.city,
        latitude: data.lat,
        longitude: data.lon,
        timezone: data.timezone,
        isp: data.isp,
        organization: data.org,
        as: data.as,
        error: data.status === 'fail' ? data.message : null
      })
    },
    {
      name: 'ipapi.co',
      url: `https://ipapi.co/${ip}/json/`,
      transform: (data) => ({
        success: !data.error,
        ip: data.ip,
        country: data.country_name,
        countryCode: data.country_code,
        region: data.region,
        city: data.city,
        latitude: data.latitude,
        longitude: data.longitude,
        timezone: data.timezone,
        isp: data.org,
        organization: data.org,
        as: data.asn,
        error: data.error ? data.reason : null
      })
    },
    {
      name: 'ipinfo.io',
      url: `https://ipinfo.io/${ip}/json`,
      transform: (data) => {
        const [lat, lng] = (data.loc || '0,0').split(',');
        return {
          success: !data.error,
          ip: data.ip,
          country: data.country,
          countryCode: data.country,
          region: data.region,
          city: data.city,
          latitude: parseFloat(lat),
          longitude: parseFloat(lng),
          timezone: data.timezone,
          isp: data.org,
          organization: data.org,
          as: data.org,
          error: data.error || null
        };
      }
    }
  ];

  for (const service of services) {
    try {
      console.log(`Trying ${service.name} for IP: ${ip}`);
      const response = await axios.get(service.url, {
        timeout: 5000,
        headers: {
          'User-Agent': 'IP-Location-API/1.0'
        }
      });
      
      const transformedData = service.transform(response.data);
      
      if (transformedData.success && transformedData.country) {
        return {
          success: true,
          data: transformedData,
          source: service.name
        };
      }
    } catch (error) {
      console.log(`${service.name} failed:`, error.message);
      continue;
    }
  }

  throw new Error('All geolocation services failed');
}

// Root endpoint - serve test page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'IP Location API is running',
    timestamp: new Date().toISOString()
  });
});

// Main endpoint - Get location for current client IP automatically
app.get('/api/location', async (req, res) => {
  try {
    let clientIP = getClientIP(req);
    
    // Handle localhost and private IPs by using a fallback public IP for testing
    if (!clientIP || clientIP === '::1' || clientIP.startsWith('127.') || clientIP.startsWith('192.168.') || clientIP.startsWith('10.') || clientIP.startsWith('172.')) {
      // For development/testing purposes, try to get real public IP
      try {
        const ipResponse = await axios.get('https://api.ipify.org?format=json', { timeout: 3000 });
        clientIP = ipResponse.data.ip;
      } catch (ipError) {
        // If we can't get the real IP, return a helpful message
        return res.json({
          success: false,
          error: 'Cannot determine location for localhost or private IP addresses',
          ip: clientIP,
          message: 'API is running on localhost. In production, this will automatically detect the user\'s real IP address.',
          suggestion: 'Deploy to a public server or test with /api/location/8.8.8.8'
        });
      }
    }

    // Validate IP address format
    if (!isValidIP(clientIP)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid IP address format',
        ip: clientIP
      });
    }

    const result = await getLocationData(clientIP);
    res.json(result);

  } catch (error) {
    console.error('Error getting client location:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get location data',
      message: error.message
    });
  }
});

// Get location for specific IP
app.get('/api/location/:ip', async (req, res) => {
  try {
    const { ip } = req.params;

    // Validate IP address format
    if (!isValidIP(ip)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid IP address format',
        ip: ip
      });
    }

    // Check for private/localhost IPs
    if (ip === '127.0.0.1' || ip === 'localhost' || ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.')) {
      return res.json({
        success: false,
        error: 'Cannot determine location for localhost or private IP addresses',
        ip: ip,
        message: 'Please use a public IP address'
      });
    }

    const result = await getLocationData(ip);
    res.json(result);

  } catch (error) {
    console.error('Error getting location for IP:', req.params.ip, error);
    res.status(500).json({
      success: false,
      error: 'Failed to get location data',
      message: error.message,
      ip: req.params.ip
    });
  }
});

// Get bulk location data for multiple IPs
app.post('/api/location/bulk', async (req, res) => {
  try {
    const { ips } = req.body;

    if (!ips || !Array.isArray(ips)) {
      return res.status(400).json({
        success: false,
        error: 'Request body must contain an array of IP addresses',
        example: { ips: ['8.8.8.8', '1.1.1.1'] }
      });
    }

    if (ips.length > 10) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 10 IP addresses allowed per request'
      });
    }

    const results = [];
    
    for (const ip of ips) {
      try {
        if (!isValidIP(ip)) {
          results.push({
            ip: ip,
            success: false,
            error: 'Invalid IP address format'
          });
          continue;
        }

        const result = await getLocationData(ip);
        results.push({
          ip: ip,
          ...result
        });
      } catch (error) {
        results.push({
          ip: ip,
          success: false,
          error: error.message
        });
      }
    }

    res.json({
      success: true,
      count: results.length,
      results: results
    });

  } catch (error) {
    console.error('Error in bulk location lookup:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process bulk location request',
      message: error.message
    });
  }
});

// Handle 404 for undefined routes
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    availableEndpoints: [
      'GET /api/health - Health check',
      'GET /api/location - Get your location (auto-detects IP)',
      'GET /api/location/:ip - Get location for specific IP',
      'POST /api/location/bulk - Get locations for multiple IPs'
    ]
  });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🌍 IP Location API is running on port ${PORT}`);
  console.log(`🏠 Test interface: http://localhost:${PORT}`);
  console.log(`📍 Health check: http://localhost:${PORT}/api/health`);
  console.log(`🔍 Auto-detect your location: http://localhost:${PORT}/api/location`);
  console.log(`🌐 Specific IP example: http://localhost:${PORT}/api/location/8.8.8.8`);
  console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;