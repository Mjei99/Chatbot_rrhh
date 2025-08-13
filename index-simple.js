// Versión simplificada para probar conectividad básica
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
  console.log('🚀 Iniciando bot SIMPLIFICADO de WhatsApp...');
  console.log('📡 URL de n8n:', N8N_WEBHOOK_URL);
  console.log('⏳ Conectando...\n');
  
  // Timeout de seguridad
  const safetyTimeout = setTimeout(() => {
    console.log('⏰ Timeout de seguridad - No se completó la conexión en 45 segundos');
    console.log('🔄 Reiniciando...');
    start();
  }, 45000);

  try {
    const { version } = await fetchLatestBaileysVersion();
    console.log('📱 Versión de WhatsApp Web:', version);

    const sock = makeWASocket({
      version,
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
      ws: { rejectUnauthorized: false }
    });

    sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;
      
      console.log('🔄 Estado:', connection);
      console.log('📊 Update completo:', JSON.stringify(update, null, 2));

      if (qr) {
        console.log('📱 QR Code:');
        qrcode.generate(qr, { small: true });
      }

      if (connection === 'open') {
        clearTimeout(safetyTimeout); // Limpiar timeout
        console.log('✅ Conectado!');
        
        // Test n8n
        axios.post(N8N_WEBHOOK_URL, {
          from: 'test@whatsapp.net',
          message: 'Bot conectado - Test n8n',
          timestamp: new Date().toISOString(),
          type: 'test'
        }).then(() => console.log('✅ n8n OK')).catch(e => console.log('❌ n8n error:', e.message));
      }

      if (connection === 'close') {
        console.log('❌ Desconectado');
        console.log('🔍 Error details:', JSON.stringify(lastDisconnect, null, 2));
        const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== 401;
        if (shouldReconnect) {
          console.log('🔄 Reconectando...');
          setTimeout(start, 5000);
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
          }).then(() => console.log('✅ Enviado a n8n')).catch(e => console.log('❌ Error n8n:', e.message));
        }
      }
    });

  } catch (error) {
    console.error('💥 Error:', error.message);
    process.exit(1);
  }
}

start(); 