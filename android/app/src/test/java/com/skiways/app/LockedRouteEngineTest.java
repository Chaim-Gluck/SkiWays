package com.skiways.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.Test;

public class LockedRouteEngineTest {
    private static final String PACKET = """
            {
              "path": {
                "pts": [{"s":0,"lon":10,"lat":46,"leg":0},{"s":100,"lon":10.0013,"lat":46,"leg":0},
                        {"s":200,"lon":10.0026,"lat":46,"leg":1}],
                "legStartS":[0,100],"legEndS":[100,200],"totalM":200
              },
              "steps":[{"fromLeg":0,"toLeg":0,"kind":"piste","name":"1"},
                       {"fromLeg":1,"toLeg":1,"kind":"piste","name":"2"}],
              "stops":[],"unclearLegs":[false,false],
              "text":{"nav.voice.ahead":"In {{meters}} m. {{action}}","nav.voice.piste":"Follow piste {{piste}}.",
                      "nav.watch.followPiste":"Follow piste",
                      "nav.voice.arrived":"Arrived.","nav.voice.destinationAhead":"Destination ahead."},
              "preview":{"legs":[{"kind":"piste","durationS":10},{"kind":"piste","durationS":10}],
                         "trueMps":{"green":8,"blue":10,"red":12,"black":14},
                         "progress":{"s":0,"playing":false,"lastCue":-1},"action":"play","factor":1}
            }
            """;
    private LockedRouteEngine engine(String packet) throws Exception {
        return new LockedRouteEngine(
            Files.newBufferedReader(Path.of("src", "main", "assets", "generated-navigation", "engine.js")), packet);
    }

    @Test
    public void packagedPreviewSpeaksInRhinoWithoutLocationOrWebView() throws Exception {
        LockedRouteEngine engine = engine(PACKET);
        String frame = engine.previewTick(0, 50000, false, true, null, 0);
        assertTrue(frame.contains("\"playback\":{\"s\":0,\"playing\":true"));
        int turns = 0;
        int arrivals = 0;
        for (int i = 1; i <= 45; i++) {
            frame = engine.previewTick(500, 50000L + i * 500, false, true, null, 0);
            if (frame.contains("\"utterance\":\"In ") && frame.contains("Follow piste 2.\"")) turns++;
            if (frame.contains("\"utterance\":\"Arrived.\"")) arrivals++;
        }
        assertEquals(1, turns);
        assertEquals(1, arrivals);
        assertTrue(frame.contains("\"playback\":{\"s\":200,\"playing\":false"));
    }

    @Test
    public void skipUpdatesProgressBothInInitialPacketAndWhilePlaying() throws Exception {
        LockedRouteEngine running = engine(PACKET);
        running.previewTick(0, 50000, false, true, null, 0);
        assertSkip(running.previewTick(0, 50500, false, true, "skip", 1), true);
        String secondSkip = running.previewTick(0, 51000, false, true, "skip", 1);
        assertFinishApproach(secondSkip, true);

        LockedRouteEngine paused = engine(PACKET.replace("\"action\":\"play\"", "\"action\":\"skip\""));
        assertSkip(paused.previewTick(0, 50000, false, true, null, 0), false);
    }

    @Test
    public void firstSkipStillWorksAfterPlaybackPassesTheFirstInstruction() throws Exception {
        LockedRouteEngine running = engine(PACKET);
        running.previewTick(0, 50000, false, true, null, 0);
        for (int i = 1; i <= 11; i++) running.previewTick(1000, 50000L + i * 1000, false, true, null, 0);
        assertFinishApproach(running.previewTick(0, 61100, false, true, "skip", 1), true);
    }

    @Test
    public void wristInstructionsRemainAvailableWhenPhoneSpeechIsOff() throws Exception {
        LockedRouteEngine preview = engine(PACKET.replace("\"action\":\"play\"", "\"action\":\"skip\""));
        String frame = preview.previewTick(0, 50000, false, false, null, 0);
        assertTrue(frame, frame.contains("\"instruction\":\"Follow piste 2\""));
        assertTrue(frame, frame.contains("\"actionLabel\":\"Follow piste\""));
        assertTrue(frame, frame.contains("\"terrainLabel\":\"2\""));
        assertTrue(frame, frame.contains("\"validForMs\":3000"));
        assertTrue(frame, !frame.contains("\"utterance\""));
        frame = preview.previewTick(0, 50500, true, false, null, 0);
        assertTrue(frame, frame.contains("\"reason\":\"needsReview\""));
        assertTrue(frame, !frame.contains("\"wrist\""));
    }

    private void assertSkip(String frame, boolean playing) {
        assertTrue(frame, frame.contains("\"playback\":{\"s\":50,\"playing\":" + playing));
        assertTrue(frame, frame.contains("\"skipBoundary\":100"));
        assertTrue(frame, frame.contains("Follow piste 2."));
    }

    private void assertFinishApproach(String frame, boolean playing) {
        assertTrue(frame, frame.contains("\"playing\":" + playing));
        assertTrue(frame, frame.contains("\"skipBoundary\":200"));
        assertTrue(frame, frame.contains("Destination ahead."));
    }
}
