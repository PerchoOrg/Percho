-- Three more things the admin's Mac mini page can ask of the Mac (phase1268).
--
-- Owner 2026-12-25, of a "1 problem" that was a service somebody had switched
-- off on purpose: 「不知道是啥怎么修」, and 「除了restart还有别的操作空间吗」. The
-- page could only restart, so a service stopped by hand stayed "not running"
-- — and an open incident — until it was started again.
--
--   stop    switch a service off and keep it off (`launchctl disable`), which
--           is also how it is known to be meant: no problem, no email
--   start   switch it on again
--   drain   the render workers start again on the newest code, each when the
--           job in its hands is done, so nothing is thrown away
alter table public.host_commands
  drop constraint host_commands_action_check,
  add constraint host_commands_action_check
    check (action in ('restart', 'start', 'stop', 'drain', 'tour-step', 'board'));
