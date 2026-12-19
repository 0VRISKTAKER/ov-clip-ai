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

    def test_nearby_candidates_are_deduplicated(self):
        segments = [
            {"start": 10, "end": 20, "text": "Wait this is a very surprising moment right here!"},
            {"start": 12, "end": 22, "text": "This is another sentence about the same surprising moment."},
            {"start": 70, "end": 80, "text": "Here is a totally different story with enough words."},
        ]
        clips = rank_moments(segments, duration=120, clip_length=30)
        self.assertLessEqual(len(clips), 2)


if __name__ == "__main__":
    unittest.main()
