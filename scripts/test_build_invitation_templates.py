import unittest

from build_invitation_templates import apply_text_rules


class InvitationTemplateRulesTests(unittest.TestCase):
    def test_repeated_blank_names_map_to_both_couple_fields(self):
        self.assertEqual(
            apply_text_rules('14-modele-vierge-rouge', 'Prénom & Prénom'),
            '{{bride}} & {{groom}}',
        )

    def test_single_name_rule_replaces_all_occurrences(self):
        self.assertEqual(
            apply_text_rules('03-orange-emma-daniel', 'Emma & Daniel invite Emma'),
            '{{bride}} & {{groom}} invite {{bride}}',
        )


if __name__ == '__main__':
    unittest.main()
