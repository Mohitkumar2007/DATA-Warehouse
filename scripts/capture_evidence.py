"""Capture measured public/demo verification evidence; never copies raw uploads."""
import json
from pathlib import Path
import platform
import urllib.request

root=Path(__file__).resolve().parents[1]
base='http://127.0.0.1:8000/api/v1'
def get(path):
    return json.load(urllib.request.urlopen(base+path,timeout=120))

datasets=get('/datasets')['items']
evidence={'environment':{'python':platform.python_version(),'os':platform.system(),'machine':platform.machine(),'processor':platform.processor()},'datasets':[]}
for dataset in datasets:
    # Only capture the public samples and the deterministic synthetic seed.
    if not (dataset['synthetic'] or dataset['source']=='WEKA official supermarket.arff' or dataset['checksum']=='43465a06f2ccf7c8b5bd2892bc7defb52f97487934fe93b16ae4c3936424676d'):
        continue
    item={key:dataset[key] for key in ('id','name','source','synthetic','seed','checksum','quality')}
    runs=get('/mining/runs?dataset_id='+dataset['id'])['items']
    item['runs']=[]
    products={p['product_id']:p['product_name'] for p in get('/analytics/products?dataset_id='+dataset['id']+'&limit=1000')['items']}
    for algorithm in ('apriori','fpgrowth'):
        run=next((r for r in runs if r['algorithm']==algorithm and r['status']=='completed'),None)
        if run:
            recorded={key:run[key] for key in ('id','algorithm','status','weka_version','runtime_ms','parameters','statistics','started_at','finished_at')}
            rules=get('/mining/runs/'+run['id']+'/rules?limit=5')['items']
            recorded['leading_rules']=[{**rule,'antecedent_names':[products.get(p,p) for p in rule['antecedent']],'consequent_names':[products.get(p,p) for p in rule['consequent']]} for rule in rules]
            item['runs'].append(recorded)
    evidence['datasets'].append(item)
(root/'docs'/'mining-verification.json').write_text(json.dumps(evidence,indent=2),encoding='utf-8')
print('Saved docs/mining-verification.json')
for dataset in evidence['datasets']:
    print(dataset['name'],[(r['algorithm'],r['statistics']['rule_count']) for r in dataset['runs']])
