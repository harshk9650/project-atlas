import argparse,json
class Cell:
    def __init__(self,method='PNS',fault='none'):
        self.method=method; self.fault=fault; self.events=[]; self.station=None; self.pose='park'; self.active=False; self.ready=False
    def log(self,device,event,**data):
        row=dict(step=len(self.events)+1,device=device,event=event,**data); self.events.append(row); print(json.dumps(row))
    def initialize(self):
        self.ready=True; self.log('cell','virtual devices ready',method=self.method)
    def move_track(self,station):
        if not self.ready or self.active or self.pose!='park': raise RuntimeError('track interlock')
        self.log('track','virtual request',station=station)
        if self.fault=='track' and station=='A': raise RuntimeError('arrival timeout (injected)')
        self.station=station; self.log('track','virtual arrival',station=station)
    def motion(self,kind,target):
        if not self.ready or self.station!='A': raise RuntimeError('station not verified')
        self.log('robot','mock program request',method=self.method,kind=kind,target=target)
        self.pose=target; self.log('robot','virtual completion',pose=target)
    def movej(self,target): self.motion('joint',target)
    def movel(self,target): self.motion('linear',target)
    def weld(self):
        self.log('welder','fictional recipe selected',recipe='DEMO_ONLY')
        if self.fault=='process': raise RuntimeError('virtual process unavailable')
        self.active=True; self.log('welder','virtual process active')
        self.movel('seam_end'); self.active=False; self.log('welder','virtual process complete')
    def cycle(self):
        try:
            self.initialize(); self.move_track('A'); self.movej('approach'); self.movel('seam_start'); self.weld(); self.movej('park'); self.move_track('B'); self.log('cell','PASS'); return True
        except RuntimeError as e:
            self.active=False; self.ready=False; self.log('cell','FAULT',reason=str(e)); return False
if __name__=='__main__':
    p=argparse.ArgumentParser(description='Offline fictional workcell; no hardware access'); p.add_argument('--method',choices=['PNS','RSR'],default='PNS'); p.add_argument('--fault',choices=['none','track','process'],default='none'); a=p.parse_args(); raise SystemExit(0 if Cell(a.method,a.fault).cycle() else 1)
