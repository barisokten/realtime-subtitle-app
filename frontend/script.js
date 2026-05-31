const socket = io('http://localhost:5000');
let mediaRecorder;

async function startAudioStreaming() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        // Sesi 250ms'lik paketler halinde yakala (Düşük gecikme için)
        mediaRecorder = new MediaRecorder(stream, {
            mimeType: 'audio/webm;codecs=opus'
        });

        mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0 && socket.connected) {
                // Ham ses verisini (Blob) backend'e gönder [Mimari 5.2]
                socket.emit('audio-stream', event.data);
            }
        };

        // Her 250 milisaniyede bir 'ondataavailable' tetiklenir
        mediaRecorder.start(250);
        console.log("Ses akışı başladı...");

    } catch (err) {
        console.error("Mikrofon erişim hatası:", err);
    }
}

// Uygulama başladığında çalıştır
startAudioStreaming();