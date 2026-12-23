package com.anidrive.app;

import android.content.Context;

import com.google.android.gms.cast.CastMediaControlIntent;
import com.google.android.gms.cast.framework.CastOptions.Builder;
import com.google.android.gms.cast.framework.OptionsProvider;
import com.google.android.gms.cast.framework.SessionProvider;

import java.util.List;

/** Cast ke Chromecast / Android TV memakai penerima bawaan Google (Default Media Receiver). */
public class CastOptions implements OptionsProvider {
    @Override
    public com.google.android.gms.cast.framework.CastOptions getCastOptions(Context c) {
        return new Builder()
                .setReceiverApplicationId(CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID)
                .setStopReceiverApplicationWhenEndingSession(true)
                .build();
    }

    @Override
    public List<SessionProvider> getAdditionalSessionProviders(Context c) {
        return null;
    }
}
