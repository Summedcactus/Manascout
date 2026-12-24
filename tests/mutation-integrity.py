"""Run four controlled reversions in disposable copies. Each must fail the named outcome test."""
from pathlib import Path
import subprocess
import shutil
import tempfile

cases = [
    ('app', 'rejected++;\n          continue;', 'rejected++; break;', 'contaminated first page'),
    ('printing-presentation', 'conflict ? high :', 'conflict ? low :', 'Griselbrand uses the higher'),
    ('deck-quality', 'if(land||landfallMana', 'if(/this spell costs/i.test(t)||land||landfallMana', 'Scion of Draco'),
    ('printing-presentation', 'if (token === "cosmicfoil")', 'if (false)', 'all exact treatment fixtures')
]
with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    shutil.copytree('assets/js',root/'assets/js')
    for file in ['tests/release-integrity.test.cjs','tests/fixtures/release-2026.json.gz','docs/research/materials-2026.json']:
        dest=root/file
        dest.parent.mkdir(exist_ok=True,parents=True)
        shutil.copy(file,dest)
    for module,original,mutant,name in cases:
        path=root/'assets/js'/(module+'.js')
        text=path.read_text()
        assert original in text,original
        def run():
            return subprocess.run(['node','--test','--test-name-pattern',name,'tests/release-integrity.test.cjs'],
                                  cwd=root,text=True,capture_output=True)
        good=run()
        assert good.returncode==0 and name in good.stdout,good.stdout[-500:]+good.stderr[-300:]
        path.write_text(text.replace(original,mutant,1))
        bad=run()
        path.write_text(text)
        assert bad.returncode and name in bad.stdout and 'AssertionError' in bad.stdout,bad.stdout[-650:]
        print('PASS rejected mutation in',module,'for',name)
