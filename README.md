# IP Location API

A Node.js API that provides location information based on IP addresses.

## Features

- Get location data from IP addresses
- Supports all countries worldwide
- Returns country, city, region, coordinates, and more
- CORS enabled for frontend integration
- Error handling for invalid IPs

## Installation

1. Clone the repository
2. Install dependencies:
   ```
   npm install
   ```
3. Start the server:
   ```
   npm start
   ```
   Or for development:
   ```
   npm run dev
   ```

## Usage

### Get Your Location Automatically

**Endpoint:** `GET /api/location`

This endpoint automatically detects the client's IP address and returns location information.

**Example:**
```
GET http://localhost:3000/api/location
```

**Response:**
```json
{
  "success": true,
  "data": {
    "ip": "203.0.113.45",
    "country": "United States", 
    "countryCode": "US",
    "region": "California",
    "city": "San Francisco",
    "latitude": 37.7749,
    "longitude": -122.4194,
    "timezone": "America/Los_Angeles",
    "isp": "Example ISP"
  },
  "source": "ip-api.com"
}
```

### Get Location for Specific IP Address

**Endpoint:** `GET /api/location/:ip`

**Example:**
```
GET http://localhost:3000/api/location/8.8.8.8
```

## API Endpoints

- `GET /api/location` - **Main endpoint**: Auto-detects your IP and returns location
- `GET /api/location/:ip` - Get location for specific IP address  
- `POST /api/location/bulk` - Get locations for multiple IPs (max 10)
- `GET /api/health` - Health check endpoint

## Error Handling

The API returns appropriate HTTP status codes and error messages for various scenarios:

- 400: Invalid IP address format
- 500: Internal server error
- 404: Endpoint not found