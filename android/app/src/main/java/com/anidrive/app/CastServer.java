package com.anidrive.app;

import android.util.Log;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Collections;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Server HTTP kecil di HP untuk Cast: TV (Chromecast/Android TV) mengambil video dari
 * http://<ip HP>:<port>/v/<kode acak>. Isinya dialirkan lewat Pump dari halaman (jalur Awanku/Drive yang sama),
 * hanya untuk satu video yang sedang di-cast, dan berhenti saat cast selesai.
 */
final class CastServer {
    private static ServerSocket ss;
    private static volatile String src, token, type;
    private static volatile long size = -1;
    private static final Pattern RANGE = Pattern.compile("bytes=(\\d*)-(\\d*)");

    private CastServer() {}

    /** Siapkan video dan kembalikan alamatnya untuk TV (null kalau HP tidak di jaringan lokal). */
    static synchronized String start(String videoSrc) throws IOException {
        String ip = lanIp();
        if (ip == null) throw new IOException("HP tidak tersambung ke Wi-Fi");
        Pump h = Pump.head(videoSrc, 90_000);
        size = h.total;
        type = h.type != null ? h.type : "video/mp4";
        src = videoSrc;
        byte[] r = new byte[12];
        new SecureRandom().nextBytes(r);
        StringBuilder t = new StringBuilder();
        for (byte b : r) t.append(String.format(Locale.ROOT, "%02x", b));
        token = t.toString();
        // hanya didengar di alamat Wi-Fi/LAN yang diberikan ke TV, bukan di semua jaringan HP (seluler, VPN);
        // kalau alamat HP berubah sejak cast sebelumnya, server dibuka ulang di alamat yang baru
        InetAddress at = InetAddress.getByName(ip);
        if (ss != null && !at.equals(ss.getInetAddress())) {
            try { ss.close(); } catch (IOException ignored) {}
            ss = null;
        }
        if (ss == null || ss.isClosed()) {
            ss = new ServerSocket(0, 50, at);
            Thread th = new Thread(CastServer::loop, "cast-http");
            th.setDaemon(true);
            th.start();
        }
        return "http://" + ip + ":" + ss.getLocalPort() + "/v/" + token;
    }

    static String type() { return type; }

    static synchronized void stop() {
        token = null;
        src = null;
        if (ss != null) { try { ss.close(); } catch (IOException ignored) {} ss = null; }
    }

    private static void loop() {
        ServerSocket s = ss;
        while (s != null && !s.isClosed()) {
            try {
                Socket c = s.accept();
                Thread t = new Thread(() -> serve(c), "cast-req");
                t.setDaemon(true);
                t.start();
            } catch (IOException e) {
                break;
            }
        }
    }

    private static void serve(Socket c) {
        Pump p = null;
        try (Socket sock = c) {
            sock.setSoTimeout(60_000);
            BufferedReader in = new BufferedReader(new InputStreamReader(sock.getInputStream(), StandardCharsets.ISO_8859_1));
            String line = in.readLine();
            if (line == null) return;
            String[] rq = line.split(" ");
            String range = null;
            for (String h; (h = in.readLine()) != null && !h.isEmpty(); ) {
                int i = h.indexOf(':');
                if (i > 0 && h.substring(0, i).trim().equalsIgnoreCase("range")) range = h.substring(i + 1).trim();
            }
            OutputStream out = sock.getOutputStream();
            String tok = token, s = src;
            boolean head = rq.length > 0 && rq[0].equals("HEAD");
            if (rq.length < 2 || tok == null || s == null || !rq[1].equals("/v/" + tok)) {
                out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.ISO_8859_1));
                return;
            }
            long total = size, a = 0, b = total - 1;
            boolean part = false;
            if (range != null) {
                Matcher m = RANGE.matcher(range);
                if (m.find()) {
                    part = true;
                    if (!m.group(1).isEmpty()) {
                        a = Long.parseLong(m.group(1));
                        if (!m.group(2).isEmpty()) b = Math.min(b, Long.parseLong(m.group(2)));
                    } else if (!m.group(2).isEmpty()) {
                        a = Math.max(0, total - Long.parseLong(m.group(2)));
                    }
                }
            }
            if (total >= 0 && a >= total) {
                out.write(("HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */" + total + "\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.ISO_8859_1));
                return;
            }
            StringBuilder hd = new StringBuilder();
            hd.append(part ? "HTTP/1.1 206 Partial Content\r\n" : "HTTP/1.1 200 OK\r\n");
            hd.append("Content-Type: ").append(type).append("\r\n");
            hd.append("Accept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n");
            if (total >= 0) {
                hd.append("Content-Length: ").append(b - a + 1).append("\r\n");
                if (part) hd.append("Content-Range: bytes ").append(a).append('-').append(b).append('/').append(total).append("\r\n");
            }
            hd.append("\r\n");
            out.write(hd.toString().getBytes(StandardCharsets.ISO_8859_1));
            if (head) return;
            p = Pump.open(s, a, total >= 0 ? b : -1);
            p.awaitHead(90_000);
            while (true) {
                byte[] d = p.take(90_000);
                if (d == Pump.EOF) break;
                out.write(d);
            }
            out.flush();
        } catch (IOException e) {
            Log.d(Web.TAG, "cast: sambungan TV selesai (" + e.getMessage() + ")");
        } finally {
            if (p != null) p.close();
        }
    }

    /** Alamat IPv4 HP di jaringan lokal (Wi-Fi diutamakan). */
    static String lanIp() {
        try {
            String any = null;
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress ad : Collections.list(ni.getInetAddresses())) {
                    if (!(ad instanceof Inet4Address) || !ad.isSiteLocalAddress()) continue;
                    String n = ni.getName().toLowerCase(Locale.ROOT);
                    if (n.startsWith("wlan") || n.startsWith("eth") || n.startsWith("ap")) return ad.getHostAddress();
                    if (any == null) any = ad.getHostAddress();
                }
            }
            return any;
        } catch (Exception e) {
            return null;
        }
    }
}
