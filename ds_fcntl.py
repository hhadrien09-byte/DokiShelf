
import os, errno
LOCK_SH, LOCK_EX, LOCK_NB, LOCK_UN = 1, 2, 4, 8
_locks = {}
def flock(fd, operation):
    fileno = fd.fileno() if hasattr(fd, "fileno") else fd
    info = os.fstat(fileno)
    key = (info.st_dev, info.st_ino)
    owners = _locks.setdefault(key, {})
    mode = operation & ~LOCK_NB
    if mode == LOCK_UN:
        owners.pop(fileno, None)
        if not owners:
            _locks.pop(key, None)
        return
    if mode not in (LOCK_EX, LOCK_SH):
        raise IOError(errno.EINVAL, "Unsupported lock")
    for other in list(owners):
        try:
            stat = os.fstat(other)
            if (stat.st_dev, stat.st_ino) != key:
                del owners[other]
                continue
        except OSError:
            del owners[other]
            continue
        if other != fileno and (mode == LOCK_EX or owners[other] == LOCK_EX):
            raise IOError(errno.EAGAIN, "File already locked")
    owners[fileno] = mode

def lockf(fd, cmd, len=0, start=0, whence=0):
    if len or start or whence:
        raise IOError(errno.EINVAL, "Only whole-file locks supported")
    return flock(fd, cmd)
