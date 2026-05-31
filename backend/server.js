require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const speech = require('@google-cloud/speech');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, { 
    cors: { origin: "*" } 
});

// Google Speech-to-Text Yapılandırması
const client = new speech.SpeechClient({
    keyFilename: './google-credentials.json' 
});

io.on('connection', (socket) => {
    console.log('Kullanıcı bağlandı:', socket.id);

    // --- 1. ODA YÖNETİMİ KATMANI ---
    // WebRTC ve Altyazıların karışmaması için kullanıcıları ortak odaya alıyoruz
    socket.on('join-room', (roomName) => {
        socket.join(roomName);
        console.log(`[Room] ${socket.id} kullanıcısı "${roomName}" odasına katıldı.`);
        // Odadaki diğer kullanıcıya yeni birinin geldiğini bildir
        socket.to(roomName).emit('user-joined', socket.id);
    });

    // --- 2. GOOGLE STT DÖNÜŞTÜRÜCÜ ---
    socket.on('convert-audio', async (data) => {
        console.log("Dönüştürme isteği alındı (Google STT)...");

        try {
            const audio = {
                content: Buffer.from(data.buffer).toString('base64'),
            };

            // WEBM_OPUS için sampleRateHertz parametresi gönderilmemelidir, Google otomatik çözer.
            const config = {
                encoding: 'WEBM_OPUS',
                languageCode: 'tr-TR',
            };

            const request = {
                audio: audio,
                config: config,
            };

            // Google Cloud STT servisine istek gönderiliyor
            const [response] = await client.recognize(request);
            
            // Sonuçları birleştirme
            const transcription = response.results
                .map(result => result.alternatives[0].transcript)
                .join('\n');

            console.log(`Dönüştürme Başarılı: ${transcription}`);
            
            // Altyazıyı sadece görüşmenin yapıldığı odaya yayınla
            if (data.room) {
                io.to(data.room).emit('subtitle-update', transcription || "Konuşma algılanamadı.");
            } else {
                socket.emit('subtitle-update', transcription || "Konuşma algılanamadı.");
            }

        } catch (error) {
            console.error('Google STT Hatası:', error.message);
            socket.emit('subtitle-update', "Hata: Ses metne dönüştürülemedi.");
        }
    });

    // --- 3. WEBRTC SİNYALLEŞME KATMANI (Oda Bazlı) ---
    socket.on('offer', (data) => {
        socket.to(data.room).emit('offer', data.offer);
    });

    socket.on('answer', (data) => {
        socket.to(data.room).emit('answer', data.answer);
    });

    socket.on('ice-candidate', (data) => {
        socket.to(data.room).emit('ice-candidate', data.candidate);
    });

    socket.on('disconnect', () => {
        console.log('Kullanıcı ayrıldı:', socket.id);
    });
});

const PORT = 5000;
server.listen(PORT, () => console.log(`Sunucu http://localhost:${PORT} çalışıyor`));