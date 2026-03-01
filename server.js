// I Speak Chess - API Proxy Server
// Proxies requests to Anthropic Claude API and ElevenLabs TTS API

const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3001;

// API keys from environment variables (set in Render dashboard)
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

if (!ANTHROPIC_API_KEY) {
    console.error('WARNING: ANTHROPIC_API_KEY environment variable not set!');
}
if (!ELEVENLABS_API_KEY) {
    console.error('WARNING: ELEVENLABS_API_KEY environment variable not set!');
}
if (!OPENAI_API_KEY) {
    console.warn('NOTE: OPENAI_API_KEY not set — OpenAI TTS will not be available');
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Health check endpoint
app.get('/', (req, res) => {
    res.json({ 
        status: 'I Speak Chess API Proxy is running',
        services: {
            anthropic: !!ANTHROPIC_API_KEY,
            elevenlabs: !!ELEVENLABS_API_KEY,
            openai: !!OPENAI_API_KEY
        }
    });
});

// ============================================
// ANTHROPIC CLAUDE API PROXY
// ============================================
app.post('/api/chat', async (req, res) => {
    if (!ANTHROPIC_API_KEY) {
        return res.status(500).json({ error: 'Anthropic API key not configured' });
    }

    const { model, max_tokens, system, messages } = req.body;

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

        res.json(data);

    } catch (error) {
        console.error('Anthropic proxy error:', error);
        res.status(500).json({ error: 'Failed to call Claude API' });
    }
});

// ============================================
// ELEVENLABS TEXT-TO-SPEECH API PROXY
// ============================================
app.post('/api/tts', async (req, res) => {
    if (!ELEVENLABS_API_KEY) {
        return res.status(500).json({ error: 'ElevenLabs API key not configured' });
    }

    const { text, voice_id, model_id, voice_settings } = req.body;

    if (!text || !voice_id) {
        return res.status(400).json({ error: 'Missing required fields: text, voice_id' });
    }

    try {
        const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice_id}`, {
            method: 'POST',
            headers: {
                'xi-api-key': ELEVENLABS_API_KEY,
                'Content-Type': 'application/json',
                'Accept': 'audio/mpeg'
            },
            body: JSON.stringify({
                text: text,
                model_id: model_id || 'eleven_flash_v2_5',
                voice_settings: voice_settings || {
                    stability: 0.5,
                    similarity_boost: 0.75,
                    style: 0.0,
                    use_speaker_boost: true
                }
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('ElevenLabs API error:', response.status, errorText);
            return res.status(response.status).json({ 
                error: 'ElevenLabs API error', 
                details: errorText 
            });
        }

        // Stream the audio back to the client
        res.set({
            'Content-Type': 'audio/mpeg',
            'Transfer-Encoding': 'chunked'
        });
        
        response.body.pipe(res);

    } catch (error) {
        console.error('ElevenLabs proxy error:', error);
        res.status(500).json({ error: 'Failed to call ElevenLabs API' });
    }
});

// ============================================
// ELEVENLABS VOICES LIST (for debugging/setup)
// ============================================
app.get('/api/voices', async (req, res) => {
    if (!ELEVENLABS_API_KEY) {
        return res.status(500).json({ error: 'ElevenLabs API key not configured' });
    }

    try {
        const response = await fetch('https://api.elevenlabs.io/v1/voices', {
            headers: {
                'xi-api-key': ELEVENLABS_API_KEY
            }
        });

        const data = await response.json();
        
        if (!response.ok) {
            return res.status(response.status).json(data);
        }

        // Return simplified voice list
        const voices = data.voices.map(v => ({
            voice_id: v.voice_id,
            name: v.name,
            category: v.category,
            labels: v.labels,
            preview_url: v.preview_url
        }));

        res.json({ voices });

    } catch (error) {
        console.error('Voices list error:', error);
        res.status(500).json({ error: 'Failed to fetch voices' });
    }
});


// ============================================
// OPENAI TEXT-TO-SPEECH API PROXY
// ============================================
app.post('/api/tts-openai', async (req, res) => {
    if (!OPENAI_API_KEY) {
        return res.status(500).json({ error: 'OpenAI API key not configured' });
    }

    const { text, voice, model } = req.body;

    if (!text || !voice) {
        return res.status(400).json({ error: 'Missing required fields: text, voice' });
    }

    // Valid OpenAI TTS voices
    const validVoices = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'];
    const selectedVoice = validVoices.includes(voice) ? voice : 'nova';

    try {
        const response = await fetch('https://api.openai.com/v1/audio/speech', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${OPENAI_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: model || 'tts-1',
                input: text,
                voice: selectedVoice,
                response_format: 'mp3'
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('OpenAI TTS error:', response.status, errorText);
            return res.status(response.status).json({
                error: 'OpenAI TTS error',
                details: errorText
            });
        }

        res.set({
            'Content-Type': 'audio/mpeg',
            'Transfer-Encoding': 'chunked'
        });

        response.body.pipe(res);

    } catch (error) {
        console.error('OpenAI TTS proxy error:', error);
        res.status(500).json({ error: 'Failed to call OpenAI TTS API' });
    }
});

app.listen(PORT, () => {
    console.log(`I Speak Chess API Proxy running on port ${PORT}`);
    console.log(`Anthropic API: ${ANTHROPIC_API_KEY ? 'configured' : 'NOT SET'}`);
    console.log(`ElevenLabs API: ${ELEVENLABS_API_KEY ? 'configured' : 'NOT SET'}`);
});
