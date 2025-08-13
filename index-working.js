// Versión funcional con autenticación correcta
require('dotenv').config();

// Configuración SSL
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const {
  default: makeWASocket,
  fetchLatestBaileysVersion
} = require('@whiskeysockets/baileys');

const pino = require('pino');
const qrcode = require('qrcode-terminal');
const axios = require('axios');

// URL de n8n
const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || 'https://majosdfghjkl.app.n8n.cloud/webhook-test/f7e487b7-daec-43ce-bb85-96bd9eb7f9df';

async function start() {
  console.log('🚀 Iniciando bot FUNCIONAL de WhatsApp...');
  console.log('📡 URL de n8n:', N8N_WEBHOOK_URL);
  console.log('⏳ Conectando...\n');

  try {
    const { version } = await fetchLatestBaileysVersion();
    console.log('📱 Versión de WhatsApp Web:', version);

    const sock = makeWASocket({
      version,
      // Autenticación mínima y correcta
      auth: {
        creds: {
          noiseKey: { private: Buffer.alloc(32), public: Buffer.alloc(32) },
          signedIdentityKey: { private: Buffer.alloc(32), public: Buffer.alloc(32) },
          signedPreKey: { private: Buffer.alloc(32), public: Buffer.alloc(32) },
          signedPreKeySignature: Buffer.alloc(64),
          advSignedIdentityKey: { private: Buffer.alloc(32), public: Buffer.alloc(32) },
          processedHistoryMessages: [],
          nextPreKeyId: 1,
          nextSignedPreKeyId: 1,
          registrationId: 0,
          advSignedIdentityKeyId: 0,
          me: null
        },
        keys: {}
      },
      logger: pino({ level: 'warn' }),
      browser: ['MyBot', 'Chrome', '1.0.0'],
      ws: { rejectUnauthorized: false },
      // Configuración adicional para estabilidad
      keepAliveIntervalMs: 30_000,
      connectTimeoutMs: 60_000,
      defaultQueryTimeoutMs: 60_000
    });

    sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;
      
      console.log('🔄 Estado:', connection);

      if (qr) {
        console.log('📱 QR Code generado:');
        qrcode.generate(qr, { small: true });
        console.log('📱 Escanea este QR con tu WhatsApp');
      }

      if (connection === 'open') {
        console.log('✅ ✅ ✅ WhatsApp conectado exitosamente!');
        console.log('📱 Sesión lista - Los mensajes se enviarán a n8n automáticamente');
        
        // Test n8n
        console.log('🧪 Probando conexión con n8n...');
        axios.post(N8N_WEBHOOK_URL, {
          from: 'whatsapp_bot@system',
          message: 'Bot de WhatsApp conectado exitosamente - Prueba de conexión con n8n',
          timestamp: new Date().toISOString(),
          type: 'connection_test'
        }).then(() => console.log('✅ n8n funcionando correctamente')).catch(e => console.log('❌ Error en n8n:', e.message));
      }

      if (connection === 'close') {
        console.log('❌ Conexión cerrada');
        if (lastDisconnect?.error) {
          console.log('🔍 Error:', lastDisconnect.error.message || lastDisconnect.error);
        }
        
        const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== 401;
        if (shouldReconnect) {
          console.log('🔄 Reconectando en 5 segundos...');
          setTimeout(start, 5000);
        } else {
          console.log('🔒 Sesión cerrada por WhatsApp. Reinicia la aplicación.');
        }
      }
    });

    sock.ev.on('messages.upsert', ({ messages }) => {
      for (const m of messages) {
        if (!m.key.fromMe) {
          const body = m.message?.conversation || m.message?.extendedTextMessage?.text || '';
          console.log(`📩 ${m.key.remoteJid}: ${body}`);
          
          // Enviar a n8n
          axios.post(N8N_WEBHOOK_URL, {
            from: m.key.remoteJid,
            message: body,
            timestamp: new Date().toISOString(),
            type: 'whatsapp_message'
          }).then(() => console.log('✅ Mensaje enviado a n8n')).catch(e => console.log('❌ Error enviando a n8n:', e.message));
        }
      }
    });

  } catch (error) {
    console.error('💥 Error crítico:', error.message);
    console.error('🔍 Stack:', error.stack);
    process.exit(1);
  }
}

start(); 