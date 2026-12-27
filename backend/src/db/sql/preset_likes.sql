CREATE TABLE preset_likes (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    preset_id uuid NOT NULL REFERENCES presets(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, preset_id)
);

CREATE INDEX preset_likes_period_idx ON preset_likes (preset_id, created_at DESC);
CREATE INDEX preset_likes_recent_idx ON preset_likes (user_id, created_at DESC);
