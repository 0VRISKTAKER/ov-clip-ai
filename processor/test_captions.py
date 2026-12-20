import unittest

from captions import build_ass_captions

class CaptionTests(unittest.TestCase):
    def test_word_timestamps_generate_progressive_karaoke_tags(self):
        ass = build_ass_captions([{
            "start": 1, "end": 3, "text": "hello world",
            "words": [
                {"start": 1.1, "end": 1.5, "word": "Hello"},
                {"start": 1.5, "end": 2.0, "word": "world!"}
            ]
        }], 1, 3)
        self.assertIn(r"{\kf40}Hello {\kf50}world!", ass)
        self.assertIn("PlayResX: 720", ass)
        self.assertIn("SecondaryColour", ass)

    def test_captions_are_relative_to_clip_start(self):
        ass = build_ass_captions([{
            "start": 10, "end": 13, "words": [
                {"start": 10.5, "end": 11.0, "word": "test"}
            ]
        }], 10, 20)
        self.assertIn("Dialogue: 0,0:00:00.50,0:00:01.00", ass)

    def test_falls_back_to_segment_text_without_word_times(self):
        ass = build_ass_captions([{"start": 2, "end": 4, "text": "No word timings"}], 0, 10)
        self.assertIn(r"{\kf200}No word timings", ass)

    def test_ignores_segments_outside_clip(self):
        ass = build_ass_captions([{"start": 20, "end": 22, "text": "later"}], 0, 10)
        self.assertNotIn("Dialogue:", ass)

    def test_caption_themes_and_positions_are_applied(self):
        bold = build_ass_captions([{"start": 0, "end": 2, "text": "Bold"}], 0, 3, "9:16", "bold", "top")
        classic = build_ass_captions([{"start": 0, "end": 2, "text": "Classic"}], 0, 3, "9:16", "classic", "center")
        minimal = build_ass_captions([{"start": 0, "end": 2, "text": "Minimal"}], 0, 3, "9:16", "minimal", "bottom")
        self.assertIn(",56,&H00FFFFFF", bold)
        self.assertIn(",46,&H00FFFFFF", classic)
        self.assertIn(",42,&H00FFFFFF", minimal)
        self.assertIn(",8,48,48,90,1", bold)
        self.assertIn(",5,48,48,0,1", classic)
        self.assertIn(",2,48,48,145,1", minimal)

    def test_invalid_caption_options_fall_back_to_safe_defaults(self):
        ass = build_ass_captions([], 0, 1, "9:16", "unknown", "unknown")
        self.assertIn(",56,&H00FFFFFF", ass)
        self.assertIn(",2,48,48,145,1", ass)

    def test_sanitizes_ass_override_tokens(self):
        ass = build_ass_captions([{"start": 0, "end": 2, "text": "{\pos(1,2)}safe"}], 0, 3)
        self.assertNotIn(r"{\pos", ass)
        self.assertIn("(pos(1,2))safe", ass)

if __name__ == "__main__":
    unittest.main()
