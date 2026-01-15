"""
Configuration Manager - Simplified Version
Supports loading configuration from multiple YAML files with hot reload capability
"""

import os
import re
import threading
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, Optional

import yaml
from loguru import logger

# Load .env file if it exists
try:
    from dotenv import load_dotenv
    # Look for .env file in project root
    env_path = Path(__file__).parent.parent.parent / ".env"
    if env_path.exists():
        load_dotenv(env_path)
        logger.info(f"Loaded environment variables from: {env_path}")
    else:
        logger.warning(f".env file not found at: {env_path}")
except ImportError:
    logger.warning("python-dotenv not installed, .env file will not be loaded")


class ConfigManager:
    """Configuration manager"""

    def __init__(self, config_dir: Optional[Path] = None):
        """
        Initialize configuration manager
        
        Args:
            config_dir (str): Configuration files directory, defaults to current file directory
        """
        if config_dir is None:
            # Prioritize configs folder, use current directory if it doesn't exist
            configs_dir = Path(__file__).parent / "configs"
            if configs_dir.exists():
                config_dir = configs_dir
            else:
                config_dir = Path(__file__).parent

        self.config_dir = Path(config_dir)
        self.settings: Dict[str, Any] = {}
        self._lock = threading.Lock()
        self.last_reload = None

        # Initial configuration loading
        self.reload()

    def reload(self) -> None:
        """Reload all configuration files"""
        with self._lock:
            self.settings.clear()

            # Find all .yaml and .yml files
            yaml_files = []
            for ext in ['*.yaml', '*.yml']:
                yaml_files.extend(self.config_dir.glob(ext))

            # Load each configuration file
            for yaml_file in sorted(yaml_files):  # Sort to ensure consistent loading order
                try:
                    with open(yaml_file, 'r', encoding='utf-8') as f:
                        file_config = yaml.safe_load(f) or {}

                    # Merge directly into settings
                    self._deep_merge(self.settings, file_config)
                    logger.info(f"Loaded configuration file: {yaml_file.name}")

                except Exception as e:
                    logger.error(f"Failed to load configuration file {yaml_file.name}: {e}")

            # Process variable interpolation after all files are loaded
            self._process_interpolation(self.settings)

            self.last_reload = datetime.now()
            logger.info(f"Configuration reload completed, loaded {len(yaml_files)} files")

    def _deep_merge(self, target: dict, source: dict) -> None:
        """Deep merge two dictionaries"""
        for key, value in source.items():
            if key in target and isinstance(target[key], dict) and isinstance(value, dict):
                self._deep_merge(target[key], value)
            else:
                target[key] = value

    def _process_interpolation(self, config_dict: dict) -> None:
        """Process variable interpolation in configuration values"""
        def interpolate_value(value, path=""):
            if isinstance(value, str):
                # Find all ${...} patterns
                pattern = r'\$\{([^}]+)\}'
                matches = re.findall(pattern, value)
                
                if matches:
                    result = value
                    for match in matches:
                        # Get the referenced value
                        ref_value = self._get_raw_value(match)
                        if ref_value is not None:
                            result = result.replace(f"${{{match}}}", str(ref_value))
                        else:
                            logger.warning(f"Variable reference '${{{match}}}' not found in config path: {path}")
                    return result
                return value
            elif isinstance(value, dict):
                for k, v in value.items():
                    value[k] = interpolate_value(v, f"{path}.{k}" if path else k)
            elif isinstance(value, list):
                for i, item in enumerate(value):
                    value[i] = interpolate_value(item, f"{path}[{i}]" if path else f"[{i}]")
            return value

        interpolate_value(config_dict)

    def _get_raw_value(self, key: str) -> Any:
        """Get raw configuration value without environment variable override"""
        keys = key.split('.')
        value = self.settings

        for k in keys:
            if isinstance(value, dict) and k in value:
                value = value[k]
            else:
                return None

        return value

    def _get(self, key: str, default: Any = None) -> Any:
        """
        Get configuration value (private method)

        Args:
            key (str): Configuration key, supports dot-separated nested keys like "database.host"
            default (Any): Default value
            
        Returns:
            Configuration value
        """
        with self._lock:
            # Support environment variable override
            env_key = key.replace('.', '_').upper()
            env_value = os.getenv(env_key)
            if env_value is not None:
                return env_value

            # Get from configuration
            keys = key.split('.')
            value = self.settings

            for k in keys:
                if isinstance(value, dict) and k in value:
                    value = value[k]
                else:
                    return default

            return value

    def _set(self, key: str, value: Any) -> None:
        """
        Set configuration value (runtime, private method)

        Args:
            key (str): Configuration key
            value (Any): Configuration value
        """
        with self._lock:
            keys = key.split('.')
            target = self.settings

            # Navigate to target location
            for k in keys[:-1]:
                if k not in target:
                    target[k] = {}
                target = target[k]

            # Set value
            target[keys[-1]] = value


# Global configuration instance
config = ConfigManager()


# Convenience functions
def get_config(key: str, default: Any = None) -> Any:
    """
    Convenience function to get configuration value.

    Args:
        key (str): Configuration key, supports dot-separated nested keys like "database.host".
        default (Any): Default value for this key.

    Returns:
        Configuration value.
    """
    return config._get(key, default)


def set_config(key: str, value: Any) -> None:
    """
    Convenience function to set configuration value.

    Args:
        key (str): Configuration key.
        value (Any): Configuration value.
    """
    config._set(key, value)


def reload_config() -> None:
    """Convenience function to reload configuration"""
    config.reload()
