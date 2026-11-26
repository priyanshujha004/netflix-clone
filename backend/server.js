import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import connectDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import favoriteRoutes from './routes/favoriteRoutes.js';
import movieRoutes from './routes/movieRoutes.js';
import genreRoutes from './routes/genreRoutes.js';
import { generalLimiter, searchLimiter } from './middleware/rateLimiter.js';

console.log('Access Token  :', process.env.ACCESS_TOKEN_TTL);
console.log('Refresh Token :', process.env.REFRESH_TOKEN_TTL);

const app = express();

// Trust proxy for reverse proxies / load balancers (e.g. Render, Heroku)
app.set('trust proxy', 1);

// Middleware
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

    app.use(cors({
        origin(origin, callback) {
            // This will print the exact origin causing the crash to your terminal
            console.log("Incoming request origin:", origin); 
            
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error(`Origin ${origin} not allowed by CORS`));
        },
        credentials: true,
    }));
    
app.use(helmet());
app.use(express.json());
app.use(cookieParser());

// Rate Limiting
app.use('/api/', generalLimiter);
app.use('/api/movies/search', searchLimiter);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/movies', movieRoutes);
app.use('/api/genres', genreRoutes);


// Base Route
app.get('/', (req, res) => {
    res.send('Netflix Clone API is Running...');
});

const PORT = process.env.PORT || 5001;

// Start server only after database connects successfully
const startServer = async () => {
    try {
        await connectDB();
        app.listen(PORT, () => {
            console.log(`Server Running on Port ${PORT}`);
        });
    } catch (error) {
        console.error(`Database connection failed. Server not started: ${error.message}`);
        process.exit(1);
    }
};

startServer();
