"""Create an isolated Testnet build without changing public contract sources."""
from pathlib import Path
import shutil,sys
here=Path(__file__).resolve().parent
dest=Path(sys.argv[1])
shutil.copytree(here.parent/'liqward-keeper-v2',dest,ignore=shutil.ignore_patterns('target'))
p=dest/'src/lib.rs'
s=p.read_text()
a=s.index('    /// Permissionless verified rescue:')
b=s.index('        if get::<bool>',s.index('caller.require_auth();',a))
s=s[:a]+(here/'lease.rs').read_text()+s[b:]
s=s.replace('enum DataKey {','enum DataKey {\n    Guest, Expiry, Refill,')
s=s.replace('let new_reserve = reserve - net_spent - bounty;', '''let new_reserve = reserve - net_spent - bounty;
        e.storage().instance().set(&DataKey::Refill,&net_spent);''')
p.write_text(s)
p=dest/'src/test.rs'
p.write_text(p.read_text().split('#[test]')[0]+(here/'tests.rs').read_text())
