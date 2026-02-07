// I Speak Chess - API Proxy Server
// This server keeps your Anthropic API key secure on the server side

const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3001;

// Get API key from environment variable (set in Render dashboard)
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

if (!ANTHROPIC_API_KEY) {
    console.error('WARNING: ANTHROPIC_API_KEY environment variable not set!');
}

// Middleware
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/', (req, res) => {
    res.json({ status: 'I Speak Chess API Proxy is running' });
});

// Proxy endpoint for Claude API
app.post('/api/chat', async (req, res) => {
    if (!ANTHROPIC_API_KEY) {
        return res.status(500).json({ error: 'API key not configured' });
    }

    const { model, max_tokens, system, messages } = req.body;

    // Validate required fields
    if (!model || !messages) {
        return res.status(400).json({ error: 'Missing required fields: model, messages' });
    }

    try {
        const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': ANTHROPIC_API_KEY,
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify({
                model,
                max_tokens: max_tokens || 300,
                system,
                messages
            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error('Anthropic API error:', data);
            return res.status(response.status).json(data);
        }

        // Return the response
        res.json(data);

    } catch (error) {
        console.error('Proxy error:', error);
        res.status(500).json({ error: 'Failed to call Claude API' });
    }
});

app.listen(PORT, () => {
    console.log(`I Speak Chess API Proxy running on port ${PORT}`);
});
