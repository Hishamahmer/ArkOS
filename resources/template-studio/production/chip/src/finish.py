"""One queue job, from the supersampled rig through the signed tail and decode audit."""
import subprocess as sp,sys
for job in [['src/master.py','2','keycut'],['src/export.py','keycut'],['src/audit.py']]:
    print(job,flush=True)
    sp.run([sys.executable,'-B','-u',*job],check=True)
