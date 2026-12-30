-- Settings, one row per saved value (ADR-0011). The names, types, defaults, and
-- limits are defined in the code; a missing row means "not set".
-- setting_value_type says how to read the text value; the code writes it from the
-- definition. platform is 'all' unless a value is for one kind of client only.

-- +goose Up
CREATE TABLE ms_settings (
    id            uuid PRIMARY KEY,
    company_id    uuid NOT NULL REFERENCES ms_companies (id) ON DELETE RESTRICT,
    setting_group text NOT NULL,
    setting_name  text NOT NULL,
    setting_value text NOT NULL,
    setting_value_type text NOT NULL,
    platform      text NOT NULL DEFAULT 'all',
    created_at    timestamptz NOT NULL DEFAULT now(),
    created_by    uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    updated_at    timestamptz NOT NULL DEFAULT now(),
    updated_by    uuid REFERENCES id_users (id) ON DELETE RESTRICT,
    CONSTRAINT ms_settings_setting_group_format CHECK (setting_group ~ '^[a-z][a-z0-9_]{0,59}$'),
    CONSTRAINT ms_settings_setting_name_format CHECK (setting_name ~ '^[a-z][a-z0-9_]{0,59}$'),
    CONSTRAINT ms_settings_setting_value_length CHECK (char_length(setting_value) <= 2000),
    CONSTRAINT ms_settings_setting_value_type_valid
        CHECK (setting_value_type IN ('integer', 'decimal', 'boolean', 'text')),
    CONSTRAINT ms_settings_platform_valid CHECK (platform IN ('all', 'web', 'android', 'ios'))
);
CREATE UNIQUE INDEX ms_settings_company_id_group_name_platform_key
    ON ms_settings (company_id, setting_group, setting_name, platform);

-- +goose Down
DROP TABLE ms_settings;
