
def _offline(*args, **kwargs):
    return False

def _ignore(*args, **kwargs):
    return None

connected = False
initialized = False
initialize = connect = is_connected = is_initialized = _offline
run_callbacks = update_connection = update_presence = _ignore
clear_presence = shutdown = disconnect = close = _ignore
register = register_steam_game = respond = update_handlers = _ignore
update = clear = set_activity = clear_activity = _ignore

class DiscordRPC(object):
    def __init__(self, *args, **kwargs):
        self.connected = False
    connect = initialize = is_connected = _offline
    update = update_presence = clear = clear_presence = _ignore
    run_callbacks = update_connection = shutdown = close = disconnect = _ignore
    set_activity = clear_activity = _ignore

DiscordIpcClient = DiscordRPC
