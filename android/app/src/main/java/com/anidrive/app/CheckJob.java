package com.anidrive.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.util.Log;

/**
 * Cek episode baru di Awanku Drive tiap ~2 jam walau AniDrive ditutup. Kalau halaman AniDrive masih hidup
 * (di latar), halaman itu yang mengecek; kalau tidak, halaman dibuka tanpa layar sebentar (?bgcheck=1),
 * mengecek, mengirim notifikasi, lalu ditutup lagi.
 */
public class CheckJob extends JobService {
    static final int JOB_ID = 42;
    static final long PERIOD = 2 * 60 * 60 * 1000L;
    private static CheckJob running;
    private static JobParameters params;
    private static final Runnable TIMEOUT = CheckJob::done;

    static void schedule(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js == null || js.getPendingJob(JOB_ID) != null) return;
        JobInfo ji = new JobInfo.Builder(JOB_ID, new ComponentName(c, CheckJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(PERIOD)
                .setPersisted(true)
                .build();
        try { js.schedule(ji); } catch (Exception e) { Log.w(Web.TAG, "cek episode baru tidak terjadwal", e); }
    }

    @Override
    public boolean onStartJob(JobParameters p) {
        if (PlayerActivity.open) return false; // sedang menonton: jangan ganggu
        running = this;
        params = p;
        Web.checking = true;
        Web.main.postDelayed(TIMEOUT, 4 * 60 * 1000L);
        if (Web.view != null) Web.call("bgCheck", "");
        else Web.headless(getApplicationContext(), Web.HOME + "?bgcheck=1");
        return true;
    }

    /** Halaman selesai mengecek (atau waktu habis). */
    static void done() {
        Web.main.removeCallbacks(TIMEOUT);
        Web.checking = false;
        CheckJob j = running;
        JobParameters p = params;
        running = null;
        params = null;
        if (j != null && p != null) j.jobFinished(p, false);
        Web.releaseIfIdle();
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        running = null;
        params = null;
        Web.checking = false;
        Web.releaseIfIdle();
        return false;
    }
}
