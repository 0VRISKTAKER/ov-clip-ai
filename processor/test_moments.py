import unittest

from moments import rank_moments


class RankMomentsTests(unittest.TestCase):
    def test_candidates_use_requested_clip_length(self):
        segments = [
            {"start": 10, "end": 18, "text": "Bro wait what happened? This is absolutely crazy."},
            {"start": 20, "end": 29, "text": "I cannot believe that this happened today."},
            {"start": 40, "end": 48, "text": "Listen this is the truth and you won't believe it."},
        ]
        clips = rank_moments(segments, duration=100, clip_length=30)
        self.assertTrue(clips)
        self.assertTrue(all(5 <= c["end"] - c["start"] <= 30 for c in clips))
        self.assertTrue(all(0 <= c["start"] < c["end"] <= 100 for c in clips))

    def test_short_source_is_clamped_to_source_duration(self):
        segments = [{"start": 1, "end": 12, "text": "This is a complete sentence with enough spoken words."}]
        clips = rank_moments(segments, duration=12, clip_length=60)
        self.assertEqual(len(clips), 1)
        self.assertEqual(clips[0]["end"], 12)

    def test_nearby_candidates_are_deduplicated_by_overlap(self):
        segments = [
            {"start": 10, "end": 20, "text": "Wait this is a very surprising moment right here!"},
            {"start": 12, "end": 22, "text": "This is another sentence about the same surprising moment."},
            {"start": 70, "end": 80, "text": "Here is a totally different story with enough words."},
        ]
        clips = rank_moments(segments, duration=120, clip_length=30)
        for index, first in enumerate(clips):
            for second in clips[index + 1:]:
                overlap = max(0, min(first["end"], second["end"]) - max(first["start"], second["start"]))
                shorter = min(first["end"] - first["start"], second["end"] - second["start"])
                self.assertLess(overlap / shorter if shorter else 0, 0.55)

    def test_invalid_and_out_of_range_segments_are_ignored(self):
        segments = [
            {"start": 90, "end": 110, "text": "This should be clipped to the source boundary and remain valid."},
            {"start": 30, "end": 20, "text": "This has an invalid timestamp order and must disappear."},
            {"start": "not-a-time", "end": 40, "text": "This has an invalid start timestamp and must disappear."},
        ]
        clips = rank_moments(segments, duration=100, clip_length=30)
        self.assertTrue(all(0 <= c["start"] < c["end"] <= 100 for c in clips))

    def test_scene_changes_add_visual_signal(self):
        segments = [{"start": 10, "end": 20, "text": "Wait this is a very surprising moment right here!"}]
        plain = rank_moments(segments, duration=60, clip_length=30)
        visual = rank_moments(segments, duration=60, clip_length=30, scene_times=[5, 12, 16, 24, 40])
        self.assertEqual(len(plain), 1)
        self.assertEqual(len(visual), 1)
        self.assertEqual(visual[0]["sceneChanges"], 3)
        self.assertGreater(visual[0]["score"], plain[0]["score"])

    def test_invalid_scene_timestamps_are_ignored(self):
        segments = [{"start": 10, "end": 20, "text": "Wait this is a very surprising moment right here!"}]
        clips = rank_moments(segments, duration=60, clip_length=30, scene_times=[-2, 12, 1000])
        self.assertEqual(clips[0]["sceneChanges"], 1)

    def test_empty_or_too_short_source_returns_no_candidates(self):
        self.assertEqual(rank_moments([], duration=100, clip_length=30), [])
        self.assertEqual(rank_moments([{"start": 0, "end": 4, "text": "short"}], 4, 30), [])


if __name__ == "__main__":
    unittest.main()

    def test_requested_moment_type_adds_relevant_style_signal(self):
        segments = [
            {"start": 10, "end": 20, "text": "One time when I tried this, everybody laughed because it was hilarious and funny."},
            {"start": 40, "end": 50, "text": "Here is how to do it. The important first step is to learn this tip."}
        ]
        funny = rank_moments(segments, 100, 30, limit=2, moment_types=["funny"])
        overall = rank_moments(segments, 100, 30, limit=2)
        funny_by_start = {item["start"]: item for item in funny}
        overall_by_start = {item["start"]: item for item in overall}
        self.assertGreater(funny_by_start[7.0]["score"], overall_by_start[7.0]["score"])
        self.assertIn("funny", funny_by_start[7.0]["matchedMomentTypes"])
