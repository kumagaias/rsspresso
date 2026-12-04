#!/usr/bin/env python3
"""Check training opt-outs without blocking search or user-requested fetchers."""
import unittest
from pathlib import Path
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parents[1]


class RobotsPolicyTest(unittest.TestCase):
    def setUp(self):
        self.robots = RobotFileParser()
        self.robots.parse((ROOT / 'frontend/robots.txt').read_text(encoding='utf-8').splitlines())

    def test_training_agents_are_disallowed(self):
        for agent in ['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot', '__usage_ai-training']:
            with self.subTest(agent=agent):
                self.assertFalse(self.robots.can_fetch(agent, '/catalog'))

    def test_search_and_user_fetchers_remain_allowed(self):
        for agent in ['Googlebot', 'bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User']:
            with self.subTest(agent=agent):
                self.assertTrue(self.robots.can_fetch(agent, '/catalog'))


if __name__ == '__main__':
    unittest.main()
