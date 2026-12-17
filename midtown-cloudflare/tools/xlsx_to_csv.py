"""Convert first worksheet to UTF-8 CSV. pip install openpyxl."""
import argparse,csv
from openpyxl import load_workbook
p=argparse.ArgumentParser();p.add_argument('xlsx');p.add_argument('csv');a=p.parse_args();w=load_workbook(a.xlsx,read_only=True,data_only=True)
with open(a.csv,'w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows(w.active.values)
