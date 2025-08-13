// single-session.js
require('dotenv').config();

// Configuración para problemas de certificados SSL en entornos corporativos
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');

// Importar axios para hacer peticiones HTTP
const axios = require('axios');

// Configuración principal para n8n
const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL || 'https://majosdfghjkl.app.n8n.cloud/webhook-test/f7e487b7-daec-43ce-bb85-96bd9eb7f9df';

// Configuración de la carpeta de autenticación (comentada)
// const SESSION_DIR = process.env.SESSION_DIR || 'auth_info_baileys'; // Carpeta donde se guardan las credenciales

async function start() {
  console.log('🚀 Iniciando bot de WhatsApp con integración n8n...');
  console.log('📡 URL de n8n configurada:', N8N_WEBHOOK_URL);
  console.log('🔒 Configuración SSL: Ignorando verificación de certificados (entorno corporativo)');
  console.log('📱 Versión de Baileys: 6.7.18');
  console.log('⏳ Conectando a WhatsApp...\n');
  
  // Timeout de seguridad para detectar problemas
  const connectionTimeout = setTimeout(() => {
    console.log('⏰ Timeout de conexión - No se recibió respuesta en 30 segundos');
    console.log('🔍 Verificando estado de la conexión...');
  }, 30000);
  
  try {
    // Autenticación persistente con Baileys (comentada)
    // const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);

    // Obtiene la última versión compatible de WhatsApp Web
    const { version } = await fetchLatestBaileysVersion();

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
      logger: pino({ level: 'info' }), // Volver a info para ver todos los logs
      keepAliveIntervalMs: 20_000,
      connectTimeoutMs: 60_000,
      syncFullHistory: false,
      markOnlineOnConnect: false,
      browser: ['MyBot', 'Chrome', '1.0.0'],
      // Configuración SSL
      ws: {
        rejectUnauthorized: false
      }
    });

    // Evento de conexión y manejo del código QR
    sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;
      
      console.log('🔄 Estado de conexión:', connection);
      console.log('📊 Detalles del update:', JSON.stringify(update, null, 2));

      if (qr) {
        console.log('📱 Escanea este QR para vincular WhatsApp:');
        console.log('🔗 Código QR generado en la terminal:');
        qrcode.generate(qr, { small: true });
        console.log('📱 Escanea el código QR con tu WhatsApp');
      }

      if (connection === 'open') {
        clearTimeout(connectionTimeout); // Limpiar timeout
        console.log('✅ ✅ ✅ WhatsApp conectado exitosamente!');
        console.log('📱 Sesión lista - Los mensajes se enviarán a n8n automáticamente');
        
        // Enviar mensaje de prueba a n8n para verificar la conexión
        console.log('🧪 Enviando mensaje de prueba a n8n...');
        sendToN8N({
          from: 'whatsapp_bot@system',
          message: 'Bot de WhatsApp conectado exitosamente - Prueba de conexión con n8n',
          timestamp: new Date().toISOString(),
          type: 'connection_test'
        });
      }

      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = code !== DisconnectReason.loggedOut;
        console.log(`❌ Conexión cerrada (code: ${code ?? 'n/a'}) | Reconnect: ${shouldReconnect}`);
        console.log('🔍 Error completo:', JSON.stringify(lastDisconnect, null, 2));
        if (shouldReconnect) {
          console.log('🔄 Intentando reconectar en 5 segundos...');
          setTimeout(() => start().catch(console.error), 5_000);
        } else {
          console.log('🔒 Sesión cerrada por WhatsApp. Reinicia la aplicación para re-vincular.');
        }
      }
    });

    // Guardar las credenciales de la sesión (comentada)
    // sock.ev.on('creds.update', saveCreds);

    // Función para enviar mensajes a n8n
    async function sendToN8N(data) {
      try {
        const response = await axios.post(N8N_WEBHOOK_URL, data, {
          headers: {
            'Content-Type': 'application/json',
          }
        });
        
        if (response.status === 200) {
          console.log('✅ Mensaje enviado a n8n exitosamente');
        } else {
          console.log('❌ Error al enviar a n8n:', response.status);
        }
      } catch (error) {
        console.error('❌ Error al enviar a n8n:', error.message);
      }
    }

    // Log de mensajes entrantes y envío a n8n
    sock.ev.on('messages.upsert', ({ messages }) => {
      for (const m of messages) {
        const from = m.key.remoteJid;
        const body =
          m.message?.conversation ||
          m.message?.extendedTextMessage?.text ||
          m.message?.imageMessage?.caption ||
          '';
        if (!m.key.fromMe) {
          console.log(`📩 ${from}: ${body}`);
          
          // Enviar mensaje a n8n
          sendToN8N({
            from: from,
            message: body,
            timestamp: new Date().toISOString(),
            type: 'whatsapp_message'
          });
        }
      }
    });

    // Enviar mensaje rápido por CLI (comentado por ahora)
    /*
    const [phone, ...textParts] = process.argv.slice(2);
    if (phone && textParts.length) {
      const jid = phone.replace(/[^\d]/g, '') + '@s.whatsapp.net';
      const text = textParts.join(' ');
      try {
        await sock.waitForConnectionUpdate((u) => u.connection === 'open');
        await sock.sendMessage(jid, { text });
        console.log('📤 Mensaje enviado.');
      } catch (err) {
        console.error('No se pudo enviar el mensaje:', err?.message || err);
      }
    }
    */

  } catch (error) {
    console.error('Error al iniciar sesión:', error?.message || error);
    process.exit(1);
  }
}

// Iniciar el bot
start();
