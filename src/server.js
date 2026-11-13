import { connectDB, disconnectDB } from './config/configdb.js'
import authRoutes from './routes/authRoutes.js'
import productsRoutes from './routes/productsRoutes.js'
import cartRoutes from './routes/cartRouters.js'
import express from 'express'
import dotenv from 'dotenv'
import orderRoutes from './routes/orderRoutes.js'
import webhookRoutes from './routes/webhookRoutes.js'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import emailRecoveryRoutes from './routes/emailRecoveryRoutes.js'
import { errorHandler } from './middleware/errorHandler.js'
import { csrfProtection } from './middleware/csrfProtection.js'

dotenv.config()

const app = express()

// Vercel envía la IP real del visitante mediante su proxy.
app.set('trust proxy', 1)

const PORT = process.env.PORT || 3001

// Cabeceras de seguridad HTTP (X-Content-Type-Options, HSTS, etc.).
app.use(helmet())

app.use(
    cors({
        origin: process.env.FRONTEND_URL,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: [
            'Content-Type',
            'Authorization',
            'Cookie',
            'Set-Cookie',
        ],
        credentials: true,
    })
)
app.use(cookieParser())
app.use(express.json())
app.use(csrfProtection)
// Vercel puede atender solicitudes sin esperar el arranque tradicional.
// Todas las rutas que consultan MongoDB esperan una conexión lista.
app.use('/api', async (req, res, next) => {
    // Una sesión anónima se rechaza antes de tocar MongoDB. Si hay cookie,
    // seguimos conectando porque profile necesita leer al usuario.
    if (
        req.method === 'GET' &&
        req.path === '/auth/profile' &&
        !req.cookies?.accessToken
    ) {
        return next()
    }

    try {
        await connectDB()
        next()
    } catch (error) {
        console.error('MongoDB no disponible para solicitud:', error.message)
        res.set('Retry-After', '10')
        return res.status(503).json({
            message: 'Base de datos temporalmente no disponible',
        })
    }
})
app.use('/api/auth', authRoutes)
app.use('/api/products', productsRoutes)
app.use('/api/cart', cartRoutes)
app.use('/api/orders', orderRoutes)
app.use('/api/webhook', webhookRoutes)
app.use('/api/internal/email-recovery', emailRecoveryRoutes)
app.use(errorHandler)
connectDB()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`)
        })
    })
    .catch(async (error) => {
        console.error('No se pudo iniciar el servidor:', error.message)

        await disconnectDB()

        process.exitCode = 1
    })
